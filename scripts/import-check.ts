// Drives the running local app (`aws amplifygen3 local run`) through invoice import, the
// evaluation run, the results page and the daily check, and compares what the database holds with
// samples/golden.json. Deletes its users and tenant after. Local only.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium, type Page } from "playwright-core";
import { seedConfirmedRules } from "./seed-confirmed-rules";

const local = JSON.parse(readFileSync("amplify.local.json", "utf8")).local;
const base = process.env.APP_URL ?? `http://localhost:${local.frontend_port}`;
if (!/^http:\/\/localhost[:/]/.test(base)) {
  console.error(`refusing to run against ${base}: import-check creates and deletes users, local only`);
  process.exit(2);
}
const chrome = [process.env.CHROME_PATH, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find((p) => p && existsSync(p));
const shots = process.env.SHOTS_DIR;
const TENANT = "Import Check Distributors";
const golden = JSON.parse(readFileSync("samples/golden.json", "utf8"));
let failures = 0;
const check = (ok: boolean, label: string) => {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
};
const text = async (page: Page) => (await page.textContent("main")) ?? "";
const sql = (q: string): Record<string, unknown>[] =>
  JSON.parse(execFileSync("aws", ["amplifygen3", "local", "db", "query", q]).toString().split("\n").filter((l) => l.startsWith("[")).pop()!);
const tenantSql = `(select id from public.tenant where name = '${TENANT}')`;

function cleanUp(emails: string[]) {
  for (const e of emails) {
    try {
      execFileSync("aws", ["amplifygen3", "local", "backend", "user", "delete", "--email", e, "--yes"], { stdio: "ignore" });
    } catch {}
  }
  execFileSync("aws", ["amplifygen3", "local", "db", "query", `delete from public.tenant where name like '${TENANT}%'`], { stdio: "ignore" });
  execFileSync("aws", ["amplifygen3", "local", "db", "query", "delete from public.ai_quota"], { stdio: "ignore" });
}

async function main() {
  const email = `import-check-${Date.now()}@example.com`;
  const password = "import-check-password";
  const browser = await chromium.launch({ executablePath: chrome });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    page.on("pageerror", (e) => console.log(`  [page error] ${e.message.slice(0, 200)}`));
    if (process.env.DEBUG_REQUESTS) {
      page.on("request", (r) => r.method() === "POST" && console.log(`  [post] ${r.url()} ${(r.postData() ?? "").length}b ${r.headers()["next-action"]?.slice(0, 8) ?? ""}`));
      page.on("response", (r) => r.request().method() === "POST" && console.log(`  [resp] ${r.status()} ${r.url()}`));
      page.on("console", (m) => console.log(`  [console ${m.type()}] ${m.text().slice(0, 200)}`));
    }
    page.on("response", (r) => {
      if (r.status() >= 500) console.log(`  [${r.status()}] ${r.request().method()} ${r.url()}`);
    });
    const shot = async (name: string) => {
      if (!shots) return;
      mkdirSync(shots, { recursive: true });
      await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
    };

    await page.goto(`${base}/sign-up`);
    await page.fill("#email", email);
    await page.fill("#password", password);
    await page.click("main button[type=submit]");
    await page.waitForURL("**/setup");
    await page.fill("#name", TENANT);
    await page.click("main button[type=submit]");
    await page.waitForURL("**/dashboard");

    await page.goto(`${base}/catalogue`);
    await page.setInputFiles("#file", "samples/item-master.csv");
    await page.click("main button[type=submit]");
    await page.waitForSelector("text=Imported 60 items");

    // Importing before any scheme exists is fine; rules come next
    const made = await seedConfirmedRules(TENANT);
    check(made === 6, `six sample schemes are confirmed (${made})`);

    const doneImport = async (expect = "Imported") => {
      const ok = page.locator(`[role=status]:has-text("${expect}")`);
      const bad = page.locator("main [role=alert]");
      try {
        await ok.or(bad).first().waitFor({ timeout: 60_000 });
      } catch (e) {
        console.log("  [stuck] page text:", ((await page.textContent("main")) ?? "").replace(/\s+/g, " ").slice(0, 600));
        throw e;
      }
      if (await bad.count()) throw new Error(`import failed: ${await bad.first().textContent()}`);
    };
    const importFile = async (path: string) => {
      await page.goto(`${base}/invoices`);
      await page.setInputFiles("#file", path);
      await page.click("button:has-text('Check file')");
      await page.waitForSelector("text=lines in");
    };

    await importFile("samples/sales-register-oct-nov.csv");
    check((await text(page)).includes("Your layout") || (await text(page)).includes("matched by their names"), "a new layout is matched by column names and says so");
    check((await page.locator("button:has-text('Import')").count()) === 1, "a clean file offers to import");
    await shot("invoices-check");
    await page.click("button:has-text('Import')");
    await doneImport();
    const first = (await text(page)).match(/Imported ([\d,]+) lines/)?.[1];
    check(Number(first?.replace(/,/g, "")) > 1500, `layout A imports (${first} lines)`);

    await importFile("samples/sales-register-dec.xlsx");
    check(!(await text(page)).includes("cannot be read") && !(await text(page)).includes("not matched"), "layout B (Excel, title rows, other column names) reads without problems");
    await page.click("button:has-text('Import')");
    await doneImport();

    const lines = Number(sql(`select count(*)::int as n from public.invoice_line where tenant_id = ${tenantSql}`)[0].n);
    check(lines === golden.historyLines, `all ${golden.historyLines} history lines are stored (${lines})`);

    await importFile("samples/sales-register-dec.xlsx");
    await page.waitForSelector("text=lines in");
    await page.click("button:has-text('Import')");
    await doneImport("Imported 0 lines");
    check(Number(sql(`select count(*)::int as n from public.invoice_line where tenant_id = ${tenantSql}`)[0].n) === lines, "importing the same file again changes nothing");
    const mappings = Number(sql(`select count(*)::int as n from public.column_mapping where tenant_id = ${tenantSql}`)[0].n);
    check(mappings === 2, `one saved mapping per layout (${mappings})`);

    await importFile("samples/sales-register-dec.xlsx");
    check((await text(page)).includes("confirmed this layout before"), "a layout imported before is recognised from its saved mapping");

    // The evaluation run against the golden file
    await page.goto(`${base}/results`);
    await page.click("button:has-text('Check invoices')");
    await page.waitForSelector("text=Checked 3,274 lines");
    const got: Record<string, number> = {};
    for (const r of sql(`select status || '/' || reason as k, count(*)::int as n from public.line_result where tenant_id = ${tenantSql} group by 1`)) got[String(r.k)] = Number(r.n);
    const want: Record<string, number> = { ...golden.statusCounts };
    // history only: the daily file is not imported yet
    const same = JSON.stringify(Object.entries(got).sort()) === JSON.stringify(Object.entries(want).sort());
    if (!same) {
      for (const k of new Set([...Object.keys(got), ...Object.keys(want)])) if (got[k] !== want[k]) console.log(`  differs: ${k} stored ${got[k] ?? 0}, golden ${want[k] ?? 0}`);
    }
    check(same, "the stored results match the golden file exactly, status and reason by status and reason");
    const attention = ["benefit_mismatch", "outside_window", "sku_not_covered"].reduce((n, s) => n + Object.entries(want).filter(([k]) => k.startsWith(`${s}/`)).reduce((a, [, v]) => a + v, 0), 0);
    await page.reload();
    check((await text(page)).includes(`To fix ${attention}`) || (await text(page)).replace(/\s+/g, " ").includes(`To fix ${attention}`), `the To fix tab counts ${attention} lines`);
    check((await page.locator("main ul > li.grid").count()) === 50, "the To fix list shows the first page of 50");
    check((await text(page)).includes("Next"), "there is a next page");
    await shot("results-desktop");
    await page.click("a:has-text('Matches the scheme')");
    await page.waitForURL("**show=qualifies**");
    check((await page.locator("main ul > li.grid").count()) === 50, "other tabs list their lines too");

    await page.goto(`${base}/results`);
    const firstRow = (await page.locator("main ul > li.grid").first().textContent()) ?? "";
    check(/₹/.test(firstRow) && /page \d/.test(firstRow), "a result shows amounts and the clause quote with its page");

    // The daily check
    await page.goto(`${base}/daily`);
    await page.setInputFiles("#file", "samples/daily-check-28-dec.csv");
    await page.click("button:has-text('Check before dispatch')");
    await page.waitForSelector("text=Fix before dispatch");
    const daily = await text(page);
    check(daily.includes("INV-2291 gives 3%") && daily.includes("Sharma Stores is at ₹61,5") && daily.includes("so the slab is 2%"), "the daily check says INV-2291 gives 3% but the slab is 2%, with the retailer's month to date");
    const flagged = golden.dailyCheck.filter((r: { status: string }) => ["benefit_mismatch", "outside_window", "sku_not_covered"].includes(r.status)).length;
    check(daily.includes(`Fix before dispatch: ${flagged} ${flagged === 1 ? "line" : "lines"}`), `${flagged} lines are flagged, as in the golden file`);
    await shot("daily-desktop");
    await page.setViewportSize({ width: 390, height: 844 });
    const wide = await page.evaluate(() =>
      [...document.querySelectorAll("body *")].filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1).slice(0, 4).map((e) => `${e.tagName.toLowerCase()}.${String(e.className).slice(0, 40)}`),
    );
    check(wide.length === 0, `the daily check has no overflow at 390 px${wide.length ? `: ${wide.join(" | ")}` : ""}`);
    await shot("daily-mobile");
    await page.goto(`${base}/results`);
    check(!(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)), "results page has no horizontal scroll at 390 px");
    await shot("results-mobile");
    await page.setViewportSize({ width: 1280, height: 900 });

    await page.goto(`${base}/daily`);
    await page.setInputFiles("#file", "samples/daily-check-28-dec.csv");
    await page.click("button:has-text('Check before dispatch')");
    await page.waitForSelector("text=Fix before dispatch");
    await page.click("button:has-text('Check and save')");
    await page.waitForSelector("text=Saved 6 lines");
    check(Number(sql(`select count(*)::int as n from public.invoice_line where tenant_id = ${tenantSql}`)[0].n) === lines + 6, "saving today's invoices adds exactly their six lines");

    // An unfamiliar layout: the columns are chosen by hand, then remembered
    const odd = "Dt,Vch #,Customer Ref,Goods,Nos,Free Nos,Unit Cost\n29-12-2026,INV-3001,Sharma Stores,RUSK 200G,2,0,1190.00\n29-12-2026,INV-3001,Sharma Stores,MARIE GOLD 100G,1,0,720.00\n";
    writeFileSync("/tmp/claude-501/odd-register.csv", odd);
    await page.goto(`${base}/invoices`);
    await page.setInputFiles("#file", "/tmp/claude-501/odd-register.csv");
    await page.click("button:has-text('Check file')");
    await page.waitForSelector("text=Choose a column for");
    check((await page.locator("button:has-text('Ask AI to suggest columns')").count()) === 1, "an unfamiliar layout offers the AI suggestion");
    await page.click("button:has-text('Ask AI to suggest columns')");
    await page.waitForSelector("text=AI service is not available");
    check(true, "with no model the suggestion fails closed and says why");
    const pick = async (field: string, label: string) => page.selectOption(`#col_${field}`, { label });
    await pick("date", "Dt");
    await pick("voucherNo", "Vch #");
    await pick("retailer", "Customer Ref");
    await pick("item", "Goods");
    await pick("qty", "Nos");
    await pick("freeQty", "Free Nos");
    await pick("rate", "Unit Cost");
    await page.click("button:has-text('Check again')");
    await page.waitForSelector("text=2 lines in 1 invoices");
    await page.click("button:has-text('Import 2 lines')");
    await doneImport("Imported 2 lines");
    await page.goto(`${base}/invoices`);
    await page.setInputFiles("#file", "/tmp/claude-501/odd-register.csv");
    await page.click("button:has-text('Check file')");
    await page.waitForSelector("text=confirmed this layout before");
    check(true, "the hand-chosen columns are remembered for that layout");

    // A stock item the catalogue does not have
    writeFileSync("/tmp/claude-501/unknown-item.csv", "Date,Particulars,Voucher No.,Stock Item,Qty,Rate\n29-12-2026,Sharma Stores,INV-3002,MYSTERY BISCUIT 77G,2,100.00\n");
    await page.goto(`${base}/invoices`);
    await page.setInputFiles("#file", "/tmp/claude-501/unknown-item.csv");
    await page.click("button:has-text('Check file')");
    await page.waitForSelector("text=not matched to your catalogue");
    check((await page.locator("button:has-text('Import')").count()) === 0, "a file with an unknown stock item cannot be imported");
  } finally {
    await browser.close();
    cleanUp([email]);
  }
  console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("import-check aborted:", e instanceof Error ? e.message : e);
  try {
    cleanUp([]);
  } catch {}
  process.exit(2);
});
