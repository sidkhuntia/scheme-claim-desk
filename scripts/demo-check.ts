// Drives the running local app through "Try the demo": the landing page, the seeded distributor,
// the headline figures, a reset after the demo was changed, and coming back. Deletes the demo
// user and tenant after. Local only.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright-core";

const local = JSON.parse(readFileSync("amplify.local.json", "utf8")).local;
const base = process.env.APP_URL ?? `http://localhost:${local.frontend_port}`;
if (!/^http:\/\/localhost[:/]/.test(base)) {
  console.error(`refusing to run against ${base}: demo-check creates and deletes users, local only`);
  process.exit(2);
}
const chrome = [process.env.CHROME_PATH, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find((p) => p && existsSync(p));
const shots = process.env.SHOTS_DIR;
const golden = JSON.parse(readFileSync("samples/golden.json", "utf8"));
const EMAIL = "demo@scheme-claim-desk.example";
let failures = 0;
const check = (ok: boolean, label: string) => {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
};
const sql = (q: string): Record<string, unknown>[] =>
  JSON.parse(execFileSync("aws", ["amplifygen3", "local", "db", "query", q]).toString().split("\n").filter((l) => l.startsWith("[")).pop()!);
const inr = (paise: number) => `₹${Math.floor(paise / 100).toLocaleString("en-IN")}${paise % 100 ? `.${String(paise % 100).padStart(2, "0")}` : ""}`;

function cleanUp() {
  try {
    execFileSync("aws", ["amplifygen3", "local", "backend", "user", "delete", "--email", EMAIL, "--yes"], { stdio: "ignore" });
  } catch {}
  execFileSync("aws", ["amplifygen3", "local", "db", "query", "delete from public.tenant where is_demo"], { stdio: "ignore" });
}

async function main() {
  cleanUp();
  const browser = await chromium.launch({ executablePath: chrome });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const text = async () => (await page.textContent("main")) ?? "";
    const shot = async (name: string) => {
      if (!shots) return;
      mkdirSync(shots, { recursive: true });
      await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
    };

    await page.goto(base);
    check((await page.locator("button:has-text('Try the demo')").count()) === 1, "the landing page offers one primary action, Try the demo");
    await shot("landing-desktop");
    await Promise.all([page.waitForURL("**/dashboard**", { timeout: 120_000 }), page.click("button:has-text('Try the demo')")]);
    const h = golden.headline;
    const dash = await text();
    check(dash.includes("Shree Ganesh Distributors, Nashik"), "the demo opens on the sample distributor");
    check(dash.includes(`Not yet claimed${inr(h.notYetClaimedPaise)}`), `the dashboard shows ${inr(h.notYetClaimedPaise)} not yet claimed, as in the golden file`);
    check(dash.includes(`Short paid${inr(h.shortPaidPaise)}`), `and ${inr(h.shortPaidPaise)} short paid`);
    check((await page.textContent("body"))!.includes("Demo with invented data"), "a bar says it is a demo and offers sample files");
    await shot("dashboard-demo");

    const first = String(sql("select id from public.tenant where is_demo")[0].id);
    await page.goto(base);
    await Promise.all([page.waitForURL("**/dashboard**"), page.click("button:has-text('Try the demo')")]);
    check(Number(sql("select count(*)::int as n from public.tenant where is_demo")[0].n) === 1 && String(sql("select id from public.tenant where is_demo")[0].id) === first, "coming back reuses the demo distributor");

    await page.goto(`${base}/results`);
    check((await page.textContent("main"))!.includes("To fix 64"), "the latest check is already there, 64 lines to fix");
    await page.goto(`${base}/schemes`);
    check((await text()).includes("SUN-DEC-SLAB") && (await text()).includes("Confirmed"), "the schemes are confirmed");

    // Change the demo, then reset it
    await page.goto(`${base}/claims`);
    await page.click("button:has-text('Build claims')");
    await page.waitForSelector("[role=status]:has-text('draft claims')");
    check(Number(sql("select count(*)::int as n from public.claim where status = 'draft'")[0].n) > 0, "building claims in the demo creates drafts");
    await page.goto(`${base}/dashboard`);
    await Promise.all([page.waitForURL("**reset=done**", { timeout: 120_000 }), page.click("button:has-text('Reset the demo')")]);
    check(Number(sql("select count(*)::int as n from public.claim where status = 'draft'")[0].n) === 0, "reset puts the demo back: no drafts");
    check((await text()).includes(`Not yet claimed${inr(h.notYetClaimedPaise)}`), "and the headline is the same again");
    check(Number(sql("select count(*)::int as n from public.invoice_line")[0].n) >= golden.historyLines, "the invoices are all there");

    for (const [name, path] of [["landing", "/"], ["dashboard", "/dashboard"]] as const) {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`${base}${path}`);
      const over = await page.evaluate(() => [...document.querySelectorAll("body *")].filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1).slice(0, 3).map((e) => `${e.tagName.toLowerCase()}.${String(e.className).slice(0, 30)}`));
      check(over.length === 0, `${name} has no overflow at 390 px${over.length ? `: ${over.join(" | ")}` : ""}`);
      await shot(`${name}-demo-mobile`);
    }
  } finally {
    await browser.close();
    cleanUp();
  }
  console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("demo-check aborted:", e instanceof Error ? e.message : e);
  try {
    cleanUp();
  } catch {}
  process.exit(2);
});
