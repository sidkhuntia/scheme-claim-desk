// Drives the running local app (`aws amplifygen3 local run`) in Chrome: sign up, set up a
// distributor, see the dashboard, sign out, sign back in. Deletes the test user and tenant after.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { chromium } from "playwright-core";

const local = JSON.parse(readFileSync("amplify.local.json", "utf8")).local;
const base = process.env.APP_URL ?? `http://localhost:${local.frontend_port}`;
if (!/^http:\/\/localhost[:/]/.test(base)) {
  console.error(`refusing to run against ${base}: flow-check creates and deletes users, local only`);
  process.exit(2);
}
const chrome = [process.env.CHROME_PATH, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find((p) => p && existsSync(p));
let failures = 0;
const check = (ok: boolean, label: string) => {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
};

async function main() {
  const email = `flow-check-${Date.now()}@example.com`;
  const password = "flow-check-password";
  const browser = await chromium.launch({ executablePath: chrome });
  try {
    const page = await browser.newPage();

    const health = await page.request.get(`${base}/api/health`);
    check(health.status() === 200 && (await health.json()).ok === true, "the health route reaches the database");

    await page.goto(`${base}/dashboard`);
    check(page.url().endsWith("/sign-in"), "a signed-out visitor is sent to sign in");

    await page.goto(`${base}/sign-up`);
    await page.fill("#email", email);
    await page.fill("#password", password);
    await page.click("main button[type=submit]");
    await page.waitForURL("**/setup");
    check(true, "sign-up lands on distributor setup");

    await page.fill("#name", "Flow Check Distributors");
    await page.click("main button[type=submit]");
    await page.waitForURL("**/dashboard");
    check((await page.textContent("h1")) === "Flow Check Distributors", "the dashboard shows the distributor's name");

    await page.click("text=Sign out");
    await page.waitForURL(`${base}/`);
    await page.goto(`${base}/dashboard`);
    check(page.url().endsWith("/sign-in"), "after sign-out the dashboard needs a sign-in again");

    await page.fill("#email", email);
    await page.fill("#password", password);
    await page.click("main button[type=submit]");
    await page.waitForURL("**/dashboard");
    check((await page.textContent("h1")) === "Flow Check Distributors", "signing in again goes straight to the same distributor");

    await page.goto(`${base}/setup`);
    check(page.url().endsWith("/dashboard"), "a user who already has a distributor cannot set up another");
  } finally {
    await browser.close();
    execFileSync("aws", ["amplifygen3", "local", "backend", "user", "delete", "--email", email, "--yes"], { stdio: "ignore" });
    execFileSync("aws", ["amplifygen3", "local", "db", "query", "delete from public.tenant where name = 'Flow Check Distributors'"], { stdio: "ignore" });
  }
  console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("flow-check aborted:", e instanceof Error ? e.message : e);
  process.exit(2);
});
