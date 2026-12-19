// Shared plumbing for the browser checks (flow-check, intake-check, import-check): finding a
// browser, the pass/fail tally, the local database helpers, and waits that hold until the page is
// really ready. Local only: every check creates and deletes users.
//
// Why the waits matter: a server-rendered page is on screen before React has attached to it. A
// click or a typed value in that window goes to a form that has no handler yet, and the browser
// posts the form natively (a GET with no file). `settled` waits until every control in the page
// belongs to React, so a click can only land on a live control.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { chromium, type Browser, type Locator, type Page, type Response } from "playwright-core";

export const SLOW = 60_000;

export function localStack() {
  const local = JSON.parse(readFileSync("amplify.local.json", "utf8")).local;
  return { local, base: (process.env.APP_URL ?? `http://localhost:${local.frontend_port}`) as string };
}

// Refuses to run against anything that is not on this machine.
export function requireLocal(script: string, base: string) {
  if (!/^http:\/\/localhost[:/]/.test(base)) {
    console.error(`refusing to run against ${base}: ${script} creates and deletes users, local only`);
    process.exit(2);
  }
}

// The environment the seed helpers use to reach the local backend.
export function localEnv(endpoint: string) {
  process.env.AMPLIFY_BACKEND_URL = endpoint;
  process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY = "hpk_v1.local";
  process.env.AWS_ACCESS_KEY_ID = "local";
  process.env.AWS_SECRET_ACCESS_KEY = "local";
  process.env.AWS_REGION = "us-east-1";
  delete process.env.AWS_PROFILE;
}

// CHROME_PATH, then Playwright's own downloaded browser (the headless shell is the lightest),
// then an installed Google Chrome.
export function browserPath(): string | undefined {
  const cache = process.env.PLAYWRIGHT_BROWSERS_PATH ?? join(homedir(), "Library/Caches/ms-playwright");
  const cached: string[] = [];
  if (existsSync(cache)) {
    const dirs = readdirSync(cache).sort().reverse();
    for (const d of dirs.filter((n) => n.startsWith("chromium_headless_shell-"))) {
      for (const sub of readdirSync(join(cache, d)).filter((n) => n.startsWith("chrome-headless-shell"))) cached.push(join(cache, d, sub, "chrome-headless-shell"));
    }
    for (const d of dirs.filter((n) => /^chromium-\d+$/.test(n))) {
      for (const sub of readdirSync(join(cache, d)).filter((n) => n.startsWith("chrome-"))) cached.push(join(cache, d, sub, "Chromium.app/Contents/MacOS/Chromium"));
    }
  }
  return [process.env.CHROME_PATH, ...cached, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find((p) => p && existsSync(p));
}

export const launch = (): Promise<Browser> => chromium.launch({ executablePath: browserPath() });

export function reporter() {
  let failures = 0;
  return {
    check(ok: boolean, label: string) {
      if (!ok) failures++;
      console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
    },
    get failures() {
      return failures;
    },
    finish(): never {
      console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
      process.exit(failures === 0 ? 0 : 1);
    },
  };
}

// ---- the local database and users

const aws = (...args: string[]) => execFileSync("aws", ["amplifygen3", "local", ...args]);

export function sql(query: string): Record<string, unknown>[] {
  return JSON.parse(aws("db", "query", query).toString().split("\n").filter((l) => l.startsWith("[")).pop()!);
}

export const count = (query: string): number => Number(sql(query)[0].n);

export function deleteUsers(emails: string[]) {
  for (const email of emails) {
    if (!/^(?:flow|intake|import)-check-(?:other-)?[0-9]+@example\.com$/.test(email)) {
      throw new Error("Refusing to clean up a non-test account");
    }
    // Charge back only the test user's quota before deleting the temporary identity.
    aws("db", "query", `
      with used as (
        delete from public.ai_quota
        where scope in (select 'user:' || id from auth."user" where email = '${email}')
        returning day, runs
      )
      update public.ai_quota q set runs = greatest(0, q.runs - used.runs)
      from used where q.scope = 'global' and q.day = used.day`);
    try {
      aws("backend", "user", "delete", "--email", email, "--yes");
    } catch {
      if (count(`select count(*)::int as n from auth."user" where email = '${email}'`)) {
        throw new Error("Could not remove temporary test user");
      }
    }
  }
}

// Exact names, never a prefix: other checks may be running on the same local database at the same
// time, each with a distributor of its own.
export function deleteTenants(...names: string[]) {
  for (const n of names) aws("db", "query", `delete from public.tenant where name = '${n.replace(/'/g, "''")}'`);
}

// ---- readiness

// True when React has attached to the element. React stores its props on every node it manages.
const REACT_PROPS = "__reactProps$";

// Waits until the page has its content and every control on it belongs to React. A control inside
// a part of the page that streams in later is covered too, because the wait covers all of them.
// Hidden inputs are left out: the ones React adds to a server action form are not its own.
export async function settled(page: Page, timeout = 20_000) {
  await page.waitForLoadState("load");
  // The page's own heading, not the grey "Loading" placeholder that stands in while it streams.
  await page.locator("main h1").first().waitFor({ timeout });
  try {
    await page.waitForFunction(
      (key) => {
        const controls = [...document.querySelectorAll("form, button, input:not([type=hidden]), select, textarea")];
        return controls.length > 0 && controls.every((el) => Object.keys(el).some((k) => k.startsWith(key)));
      },
      REACT_PROPS,
      { timeout },
    );
  } catch {
    throw new Error(`the page at ${page.url()} did not finish loading its scripts within ${timeout} ms`);
  }
}

export async function open(page: Page, base: string, path: string) {
  await page.goto(`${base}${path}`, { waitUntil: "load" });
  await settled(page);
}

// Clicks something that runs a server action and waits for the action's reply, so the next line
// reads the page after the server has answered.
export async function clickAndAwaitAction(page: Page, target: Locator, timeout = SLOW): Promise<Response> {
  const [reply] = await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST" && r.request().headers()["next-action"] !== undefined, { timeout }),
    target.click(),
  ]);
  return reply;
}

// The visible text of a part of the page with whitespace folded, for "contains this sentence"
// checks. Text that is hidden (the other of a table and its phone list) is not included.
export const flat = async (page: Page, selector = "main") => (await page.locator(selector).first().innerText()).replace(/\s+/g, " ");

// Polls until the test holds or the time is up, and returns the last answer. For counts that
// change a moment after a click, where reading once would read the old page.
export async function until<T>(read: () => Promise<T>, ok: (v: T) => boolean, timeout = 15_000): Promise<T> {
  const end = Date.now() + timeout;
  for (let v = await read(); ; v = await read()) {
    if (ok(v) || Date.now() > end) return v;
    await new Promise((r) => setTimeout(r, 150));
  }
}

// "₹1,23,456.70" as paise.
export const parseInr = (text: string): number => Math.round(Number(text.replace(/[^\d.-]/g, "")) * 100);

export const inr = (paise: number) => `₹${Math.floor(paise / 100).toLocaleString("en-IN")}${paise % 100 ? `.${String(paise % 100).padStart(2, "0")}` : ""}`;

export function screenshots(page: Page) {
  const dir = process.env.SHOTS_DIR;
  return async (name: string) => {
    if (!dir) return;
    mkdirSync(dir, { recursive: true });
    await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true });
  };
}

// Reports what goes wrong inside the page: uncaught errors and server errors.
export function watch(page: Page, label = "page") {
  const seen: string[] = [];
  page.on("pageerror", (e) => {
    seen.push(e.message.slice(0, 200));
    console.log(`  [${label} error] ${e.message.slice(0, 200)}`);
  });
  page.on("response", (r) => {
    if (r.status() >= 500) {
      seen.push(`${r.status()} ${r.url()}`);
      console.log(`  [${r.status()}] ${r.request().method()} ${r.url()}`);
    }
  });
  if (process.env.DEBUG_REQUESTS) {
    page.on("console", (m) => console.log(`  [console ${m.type()}] ${m.text().slice(0, 200)}`));
  }
  return seen;
}

// Elements that stick out past the right edge of the screen and are not inside something that
// scrolls or clips them (a wide table in its own scroll box is fine). Also reports the page
// itself scrolling sideways.
export function overflow(page: Page): Promise<string[]> {
  // No named inner functions: the script runner rewrites them with a helper the page does not have.
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const out: string[] = [];
    if (document.documentElement.scrollWidth > width) out.push(`the page scrolls sideways (${document.documentElement.scrollWidth} > ${width})`);
    for (const el of document.querySelectorAll("body *")) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || r.right <= width + 1) continue;
      const s = getComputedStyle(el);
      if (s.display === "none" || s.visibility === "hidden" || s.position === "fixed" || el.closest(".sr-only")) continue;
      let inside = false;
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(p).overflowX)) {
          inside = true;
          break;
        }
      }
      if (inside) continue;
      out.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 40)} right=${Math.round(r.right)}`);
      if (out.length >= 5) break;
    }
    return out;
  });
}

// ---- the steps every check starts with

export async function signUpAndSetUp(page: Page, base: string, email: string, password: string, tenant: string) {
  await open(page, base, "/sign-up");
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.click("main button[type=submit]");
  await page.waitForURL("**/setup");
  await settled(page);
  await page.fill("#name", tenant);
  await page.click("main button[type=submit]");
  await page.waitForURL("**/dashboard");
  await page.getByRole("heading", { level: 1 }).first().waitFor();
  await settled(page);
}

// Item master: choose the file, check it, then import what the check found. `expect` is how many
// items the file holds.
export async function importItemMaster(page: Page, base: string, file: string, expect: number) {
  await open(page, base, "/catalogue");
  await page.setInputFiles("#file", file);
  await clickAndAwaitAction(page, page.getByRole("button", { name: "Check file" }));
  await page.getByText(new RegExp(`${expect} items? in \\d+ brands? can be imported`)).waitFor({ timeout: SLOW });
  await clickAndAwaitAction(page, page.getByRole("button", { name: `Import ${expect} items` }));
  await page.locator("main [role=status]", { hasText: `Imported ${expect} items` }).waitFor({ timeout: SLOW });
}
