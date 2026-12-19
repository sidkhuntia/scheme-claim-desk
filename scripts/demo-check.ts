// Drives the running local app through "Try the live demo" with two separate browsers, the way two
// judges would: each gets its own demo account and sample distributor, can change and reset it, and
// never sees or disturbs the other's. Checks the headline figures, the loading state of the start
// button, a reset after the demo was changed, and coming back.
//
// Cleans up only what it made: the accounts it saw sign in and their sample distributors. It
// counts the other users and demo distributors before and after, and fails if they changed.
// Local only.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { parseCsv } from "../src/lib/csv";
import { chromium, type Browser, type BrowserContext, type Locator, type Page } from "playwright-core";

const local = JSON.parse(readFileSync("amplify.local.json", "utf8")).local;
const base = process.env.APP_URL ?? `http://localhost:${local.frontend_port}`;
if (!/^http:\/\/localhost[:/]/.test(base)) {
  console.error(`refusing to run against ${base}: demo-check creates and deletes users, local only`);
  process.exit(2);
}
const shots = process.env.SHOTS_DIR;
const golden = JSON.parse(readFileSync("samples/golden.json", "utf8"));
const SLOW = 120_000; // starting or resetting a demo seeds a distributor
const DEMO_EMAIL = /^demo-[0-9a-f]{12}@scheme-claim-desk\.example$/;

let failures = 0;
const check = (ok: boolean, label: string) => {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
};

const cli = (args: string[]) => execFileSync("aws", ["amplifygen3", "local", ...args], { stdio: ["ignore", "pipe", "pipe"] }).toString();
const sql = (q: string): Record<string, unknown>[] => JSON.parse(cli(["db", "query", q]).split("\n").filter((l) => l.startsWith("[")).pop() ?? "[]");
const num = (q: string) => Number(Object.values(sql(q)[0] ?? { n: 0 })[0]);
const inr = (paise: number) => `₹${Math.floor(paise / 100).toLocaleString("en-IN")}${paise % 100 ? `.${String(paise % 100).padStart(2, "0")}` : ""}`;

// What this run made. An email is recorded as soon as it is seen in a signed-in page, and only
// emails of the shape the app generates are ever interpolated into SQL.
const owned = new Set<string>();
const own = (email: string) => {
  if (!DEMO_EMAIL.test(email)) throw new Error(`not a generated demo account: ${email}`);
  owned.add(email);
  return email;
};
const tenantsMade = new Set<string>();
const tenantOf = (email: string) => {
  const id = String(sql(`select m.tenant_id as id from public.membership m join auth."user" u on u.id = m.user_id where u.email = '${email}'`)[0]?.id ?? "");
  if (id) tenantsMade.add(id);
  return id;
};
const drafts = (tenantId: string) => num(`select count(*)::int as n from public.claim where tenant_id = '${tenantId}' and status = 'draft'`);
const lines = (tenantId: string) => num(`select count(*)::int as n from public.invoice_line where tenant_id = '${tenantId}'`);
const demoTenants = () => sql("select id from public.tenant where is_demo").map((r) => String(r.id)).sort();
const userEmails = () => sql('select email from auth."user"').map((r) => String(r.email));

// Playwright's own download, whichever build is cached: the installed library may want another one.
function cachedHeadlessShell(): string | undefined {
  const cache = join(homedir(), "Library/Caches/ms-playwright");
  try {
    const dir = readdirSync(cache).filter((d) => d.startsWith("chromium_headless_shell-")).sort().pop();
    const arch = dir ? readdirSync(join(cache, dir)).find((d) => d.startsWith("chrome-headless-shell-")) : undefined;
    return dir && arch ? join(cache, dir, arch, "chrome-headless-shell") : undefined;
  } catch {
    return undefined;
  }
}

function cleanUp() {
  for (const email of owned) {
    try {
      sql(`delete from public.tenant where is_demo and id in (select m.tenant_id from public.membership m join auth."user" u on u.id = m.user_id where u.email = '${email}')`);
    } catch {}
    try {
      cli(["backend", "user", "delete", "--email", email, "--yes"]);
    } catch {}
  }
}

// Waits for the page's main text to show `what`; pages stream in behind a loading skeleton.
const mainShows = (page: Page, what: RegExp | string, timeout = 60_000) =>
  page.waitForFunction(
    ([src, flags]) => new RegExp(src, flags).test(document.querySelector("main")?.textContent ?? ""),
    typeof what === "string" ? [what.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), ""] : [what.source, what.flags],
    { timeout },
  );
const mainText = async (page: Page) => (await page.locator("main").first().textContent()) ?? "";

// A click before the page has hydrated does nothing, so click again until `then` appears.
async function clickUntil(button: Locator, then: Locator, timeout = 20_000) {
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    await button.click();
    if (await then.waitFor({ timeout: 1_500 }).then(() => true, () => false)) return;
  }
  await then.waitFor({ timeout: 1_000 });
}

async function openDemo(page: Page) {
  await page.goto(base, { waitUntil: "domcontentloaded" });
  const start = page.locator("main button:has-text('Try the live demo')").first();
  await start.waitFor();
  await start.click();
  await page.waitForURL("**/dashboard**", { timeout: SLOW });
  await mainShows(page, "Not yet claimed");
  return own((await page.locator('[title$="@scheme-claim-desk.example"]').first().getAttribute("title")) ?? "");
}

async function buildDrafts(page: Page) {
  await page.goto(`${base}/claims`, { waitUntil: "domcontentloaded" });
  await clickUntil(page.getByRole("button", { name: "Prepare claims" }), page.getByRole("button", { name: /^Create \d+ draft claims?$/ }));
  await page.getByRole("button", { name: /^Create \d+ draft claims?$/ }).click();
  await page.getByRole("status").filter({ hasText: /draft claims? created/ }).waitFor({ timeout: SLOW });
}

async function resetDemo(page: Page) {
  await page.goto(`${base}/dashboard`, { waitUntil: "domcontentloaded" });
  await mainShows(page, "Not yet claimed");
  await clickUntil(page.getByRole("button", { name: "Reset sample data" }), page.getByRole("button", { name: "Reset now" }));
  await page.getByRole("button", { name: "Reset now" }).click();
  const resetting = await page.getByRole("button", { name: "Resetting" }).waitFor({ timeout: 3_000 }).then(() => true, () => false);
  await page.waitForURL("**reset=done**", { timeout: SLOW });
  await mainShows(page, "Not yet claimed");
  return resetting;
}

async function main() {
  const demoBefore = demoTenants();
  const usersBefore = userEmails();

  const executablePath = [process.env.CHROME_PATH, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", cachedHeadlessShell()].find((p) => p && existsSync(p));
  const browser: Browser = await chromium.launch(executablePath ? { executablePath } : {});
  const contexts: BrowserContext[] = [];
  try {
    const open = async () => {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      contexts.push(context);
      const page = await context.newPage();
      page.setDefaultTimeout(30_000);
      return page;
    };
    const shot = async (page: Page, name: string) => {
      if (!shots) return;
      mkdirSync(shots, { recursive: true });
      await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
    };
    const h = golden.headline;

    // Judge A opens the demo
    const a = await open();
    await a.goto(base, { waitUntil: "domcontentloaded" });
    check((await a.locator("button:has-text('Try the live demo')").count()) >= 1, "the landing page offers Try the live demo");
    await shot(a, "landing-desktop");
    const startA = a.locator("main button:has-text('Try the live demo')").first();
    await startA.waitFor();
    await startA.click();
    const loading = await a.getByRole("button", { name: "Setting up your demo" }).waitFor({ timeout: 5_000 }).then(() => true, () => false);
    check(loading, "the start button says it is setting up while the demo is made");
    check(loading && (await a.getByRole("button", { name: "Setting up your demo" }).first().isDisabled()), "and it cannot be pressed a second time");
    await a.waitForURL("**/dashboard**", { timeout: SLOW });
    await mainShows(a, "Not yet claimed");
    const emailA = own((await a.locator('[title$="@scheme-claim-desk.example"]').first().getAttribute("title")) ?? "");
    const dash = await mainText(a);
    check(dash.includes("Shree Ganesh Distributors, Nashik"), "the demo opens on the sample distributor");
    check(dash.includes(`Not yet claimed${inr(h.notYetClaimedPaise)}`), `the dashboard shows ${inr(h.notYetClaimedPaise)} not yet claimed, as in the golden file`);
    check(dash.includes(`${inr(h.shortPaidPaise)} short paid`), `and ${inr(h.shortPaidPaise)} short paid`);
    check((await a.getByText("Sample workspace", { exact: true }).first().isVisible()) && (await a.getByText("Sample files", { exact: true }).first().isVisible()), "sample workspace and files are visible");
    await shot(a, "dashboard-demo");
    const tenantA = tenantOf(emailA);
    check(!!tenantA && demoTenants().includes(tenantA), "the demo is a distributor of its own, flagged as a demo");

    // Judge B, a different browser, opens it too
    const b = await open();
    const emailB = await openDemo(b);
    const tenantB = tenantOf(emailB);
    check(emailA !== emailB, "a second browser gets its own demo account");
    check(!!tenantB && tenantA !== tenantB, "and its own sample distributor");
    check((await mainText(b)).includes(`Not yet claimed${inr(h.notYetClaimedPaise)}`), "which shows the same headline");
    check(tenantOf(emailA) === tenantA, "the first browser's sample was not touched by the second starting");

    // Coming back in the same browser reuses its own sample
    await a.goto(base, { waitUntil: "domcontentloaded" });
    await a.locator("main button:has-text('Try the live demo')").first().click();
    await a.waitForURL("**/dashboard**", { timeout: SLOW });
    await mainShows(a, "Not yet claimed");
    check(tenantOf(emailA) === tenantA && num(`select count(*)::int as n from public.membership m join auth."user" u on u.id = m.user_id where u.email = '${emailA}'`) === 1, "coming back in the same browser reuses its sample, and makes no new one");

    // A browser with no session gets no workspace
    const stranger = await open();
    await stranger.goto(`${base}/dashboard`, { waitUntil: "domcontentloaded" });
    check(/\/sign-in/.test(stranger.url()), "a browser that has not opened the demo cannot open a workspace");

    await a.goto(`${base}/results`, { waitUntil: "domcontentloaded" });
    await a.waitForFunction(() => /Needs attention\s*64/.test(document.querySelector('[aria-label="Review views"]')?.textContent ?? ""), null, { timeout: 60_000 }).catch(() => undefined);
    check(/Needs attention\s*64/.test(await a.locator('[aria-label="Review views"]').innerText()), "the latest check is already there, 64 lines to fix");
    await a.goto(`${base}/schemes`, { waitUntil: "domcontentloaded" });
    await mainShows(a, "SUN-DEC-SLAB");
    check((await mainText(a)).includes("Confirmed"), "the schemes are confirmed");

    // The original filed claims' support CSVs, before anything is changed: every one has rows, and
    // its Total row is exactly the claim's stored total. Through the logged-in page, in its own tenant.
    const filedClaims = sql(`select id, total_paise from public.claim where tenant_id = '${tenantA}' and status <> 'draft'`);
    check(filedClaims.length === 8, `the demo starts with 8 filed claims (found ${filedClaims.length})`);
    const exportProblems: string[] = [];
    for (const claim of filedClaims) {
      const id = String(claim.id);
      const res = await a.request.get(`${base}/claims/${id}/support?format=csv`);
      if (!res.ok() || !(res.headers()["content-type"] ?? "").includes("text/csv")) {
        exportProblems.push(`${id}: HTTP ${res.status()} ${res.headers()["content-type"] ?? ""}`);
        continue;
      }
      const rows = parseCsv(await res.text());
      const total = rows.at(-1);
      const dataRows = rows.slice(1, -1);
      const toPaise = (rupees: string | undefined) => Math.round(Number(rupees) * 100);
      const rowSum = dataRows.reduce((n, r) => n + toPaise(r[7]), 0);
      const expected = Number(claim.total_paise);
      if (total?.[0] !== "Total" || dataRows.length === 0 || toPaise(total[7]) !== expected || rowSum !== expected) {
        exportProblems.push(`${id}: ${dataRows.length} rows, Total ${total?.[7]}, rows sum ${rowSum}, claim ${expected}`);
      }
    }
    check(exportProblems.length === 0, `all ${filedClaims.length} filed claims' CSV exports have rows and a total equal to the claim${exportProblems.length ? `: ${exportProblems.join(" | ")}` : ""}`);

    // Both change their sample; one resets; the other's changes stay
    await buildDrafts(a);
    await buildDrafts(b);
    const draftsA = drafts(tenantA);
    const draftsB = drafts(tenantB);
    check(draftsA > 0 && draftsB > 0, "building claims in each demo creates drafts in that demo");

    const resettingB = await resetDemo(b);
    const newTenantB = tenantOf(emailB);
    check(resettingB, "the reset button says it is resetting while it runs");
    check(drafts(newTenantB) === 0 && newTenantB !== tenantB, "reset puts the second demo back: no drafts, in a fresh distributor");
    check(!demoTenants().includes(tenantB), "and the old copy of it is gone");
    check(tenantOf(emailA) === tenantA && drafts(tenantA) === draftsA, "the first demo's drafts are still there after the second was reset");
    check((await mainText(b)).includes("Only your copy was reset"), "the reset says only this browser's copy was reset");
    check((await mainText(b)).includes(`Not yet claimed${inr(h.notYetClaimedPaise)}`), "and the headline is the same again");
    check(lines(newTenantB) >= golden.historyLines, "the invoices are all there");

    await buildDrafts(b);
    const draftsB2 = drafts(newTenantB);
    await resetDemo(a);
    const newTenantA = tenantOf(emailA);
    check(drafts(newTenantA) === 0 && newTenantA !== tenantA, "resetting the first demo puts it back too");
    check(tenantOf(emailB) === newTenantB && drafts(newTenantB) === draftsB2 && draftsB2 > 0, "and leaves the second demo's new drafts alone");
    check(lines(newTenantA) >= golden.historyLines, "the first demo's invoices are all there");

    for (const [name, path] of [["landing", "/"], ["dashboard", "/dashboard"]] as const) {
      await a.setViewportSize({ width: 1440, height: 900 });
      await a.goto(`${base}${path}`, { waitUntil: "domcontentloaded" });
      await a.locator("main").first().waitFor();
      const over = await a.evaluate(() => [...document.querySelectorAll("body *")].filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1).slice(0, 3).map((e) => `${e.tagName.toLowerCase()}.${String(e.className).slice(0, 30)}`));
      check(over.length === 0, `${name} has no overflow at 1440 px${over.length ? `: ${over.join(" | ")}` : ""}`);
      await shot(a, `${name}-demo-desktop-wide`);
    }
  } finally {
    await Promise.all(contexts.map((c) => c.close().catch(() => undefined)));
    await browser.close();
    cleanUp();
  }

  console.log(`      this run made: ${[...owned].join(", ")}`);
  check(owned.size >= 2, `the run made ${owned.size} demo accounts and has deleted them`);
  // Someone else may be using the same local app meanwhile, so compare what was there, not totals.
  const demoAfter = demoTenants();
  const usersAfter = userEmails();
  check(demoBefore.every((id) => demoAfter.includes(id)), "the demo distributors that were there before are untouched");
  check(usersBefore.every((e) => usersAfter.includes(e)), "no user that was there before was removed");
  check(owned.size > 0 && [...owned].every((e) => !usersAfter.includes(e) && !demoAfter.some((id) => tenantsMade.has(id))), "and nothing this run made is left behind");

  console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    try {
      cleanUp();
    } catch {}
    process.exit(2);
  });
}

main().catch((e) => {
  console.error("demo-check aborted:", e instanceof Error ? e.message : e);
  try {
    cleanUp();
  } catch {}
  process.exit(2);
});
