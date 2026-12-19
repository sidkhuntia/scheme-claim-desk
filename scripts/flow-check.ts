// Drives the running local app (`aws amplifygen3 local run`) in a browser: sign up, set up a
// distributor, see the workspace, sign out, sign back in. Deletes the test user and tenant after.
// Local only. See scripts/lib/check-kit.ts for the browser it uses and the waits.
import { deleteTenants, deleteUsers, launch, localStack, open, overflow, reporter, requireLocal, settled, signUpAndSetUp, watch } from "./lib/check-kit";

const { base } = localStack();
requireLocal("flow-check", base);
const { check, finish } = reporter();
const TENANT = `Flow Check Distributors ${Date.now()}`;

async function main() {
  const email = `flow-check-${Date.now()}@example.com`;
  const password = "flow-check-password";
  const browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const problems = watch(page);
    const h1 = async () => (await page.getByRole("heading", { level: 1 }).first().innerText()).trim();

    const health = await page.request.get(`${base}/api/health`);
    check(health.status() === 200 && (await health.json()).ok === true, "the health route reaches the database");

    await page.goto(`${base}/dashboard`);
    await page.waitForURL("**/sign-in");
    check(page.url().endsWith("/sign-in"), "a signed-out visitor is sent to sign in");

    await signUpAndSetUp(page, base, email, password, TENANT);
    check(page.url().endsWith("/dashboard"), "sign-up and setup land on the dashboard");
    check((await h1()) === TENANT, "the dashboard shows the distributor's name");

    // A new distributor starts at the beginning: no check has been run and nothing is imported.
    const text = (await page.locator("main").innerText()).replace(/\s+/g, " ");
    check(text.includes("No check has been run yet"), "a new distributor's dashboard says no check has been run");
    const nav = page.getByRole("navigation").filter({ has: page.getByRole("link", { name: "Item catalogue" }) }).first();
    const links = await nav.getByRole("link").allInnerTexts();
    check(["Overview", "Daily check", "Invoice review", "Claims", "Schemes", "Sales register", "Item catalogue"].every((l) => links.some((t) => t.includes(l))), "the navigation lists every section of the workspace");

    // Each section opens for a signed-in user with its own heading.
    for (const [path, heading] of [["/catalogue", "Item catalogue"], ["/schemes", "Schemes"], ["/invoices", "Sales register"], ["/results", "Invoice review"], ["/claims", "Claims"], ["/daily", "Daily check"]] as const) {
      const res = await page.goto(`${base}${path}`);
      await settled(page);
      check(res?.status() === 200 && (await h1()) === heading, `${path} opens for a signed-in user (${heading})`);
    }
    await open(page, base, "/dashboard");

    await page.getByRole("button", { name: "Sign out" }).click();
    await page.waitForURL(`${base}/`);
    await page.goto(`${base}/dashboard`);
    await page.waitForURL("**/sign-in");
    check(page.url().endsWith("/sign-in"), "after sign-out the dashboard needs a sign-in again");

    await settled(page);
    await page.fill("#email", email);
    await page.fill("#password", password);
    await page.click("main button[type=submit]");
    await page.waitForURL("**/dashboard");
    await page.getByRole("heading", { level: 1 }).first().waitFor();
    check((await h1()) === TENANT, "signing in again goes straight to the same distributor");

    await page.goto(`${base}/setup`);
    await page.waitForURL("**/dashboard");
    check(page.url().endsWith("/dashboard"), "a user who already has a distributor cannot set up another");

    // The same dashboard on a phone.
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, base, "/dashboard");
    await page.getByRole("button", { name: "Open navigation menu" }).click();
    await page.getByRole("dialog").getByRole("link", { name: "Item catalogue" }).click();
    await page.waitForURL("**/catalogue");
    check(true, "the phone menu opens and leads to a section");
    for (const path of ["/dashboard", "/catalogue"]) {
      await open(page, base, path);
      const wide = await overflow(page);
      check(wide.length === 0, `${path} has no overflow at 390 px${wide.length ? `: ${wide.join(" | ")}` : ""}`);
    }
    check(problems.length === 0, `no page errors or server errors${problems.length ? `: ${problems.join(" | ")}` : ""}`);
  } finally {
    await browser.close();
    deleteTenants(TENANT);
    deleteUsers([email]);
  }
  finish();
}

main().catch((e) => {
  console.error("flow-check aborted:", e instanceof Error ? e.message : e);
  process.exit(2);
});
