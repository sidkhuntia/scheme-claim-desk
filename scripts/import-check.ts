// Drives the running local app (`aws amplifygen3 local run`) through invoice import (check, then
// import), the evaluation run, invoice review with its evidence drawer, claims, the dashboard and
// the daily check, and compares what the database holds with samples/golden.json. Deletes its
// users and tenant after. Local only. Start the stack with OPENROUTER_API_KEY= so that no real
// model is called.
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Page } from "playwright-core";
import { seedConfirmedRules } from "./seed-confirmed-rules";
import { seedSampleClaims } from "./seed-sample-claims";
import {
  clickAndAwaitAction, count, deleteTenants, deleteUsers, flat, importItemMaster, inr, launch, localEnv, localStack, open, overflow, parseInr, reporter,
  requireLocal, screenshots, settled, signUpAndSetUp, SLOW, sql, until, watch,
} from "./lib/check-kit";

const { local, base } = localStack();
requireLocal("import-check", base);
localEnv(local.endpoint);
const { check, finish } = reporter();
// A distributor name of its own for each run, so runs on the same database cannot touch each other.
const TENANT = `Import Check Distributors ${Date.now()}`;
const tenantSql = `(select id from public.tenant where name = '${TENANT}')`;
const golden = JSON.parse(readFileSync("samples/golden.json", "utf8"));
const tmp = mkdtempSync(join(tmpdir(), "import-check-"));
const ATTENTION = ["benefit_mismatch", "outside_window", "sku_not_covered"];

function cleanUp(emails: string[]) {
  // The distributor first: its records point at the users who made them.
  deleteTenants(TENANT);
  deleteUsers(emails);
}

const ledgerRows = (page: Page) => page.locator("main table.ledger tbody tr");

async function main() {
  const email = `import-check-${Date.now()}@example.com`;
  const password = "import-check-password";
  const browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const problems = watch(page);
    const shot = screenshots(page);
    const text = () => flat(page);

    await signUpAndSetUp(page, base, email, password, TENANT);
    await importItemMaster(page, base, "samples/item-master.csv", 60);

    // Importing before any scheme exists is fine; rules come next
    const made = await seedConfirmedRules(TENANT);
    check(made === 6, `six sample schemes are confirmed (${made})`);

    // ---- The sales register: choose a file, check it, import what the check found.
    const doneImport = async (expect = "Imported") => {
      const ok = page.locator("main [role=status]", { hasText: expect });
      const bad = page.locator("main [role=alert]");
      try {
        await ok.or(bad).first().waitFor({ timeout: SLOW });
      } catch (e) {
        console.log("  [stuck] page text:", (await text()).slice(0, 600));
        throw e;
      }
      if (await bad.count()) throw new Error(`import failed: ${await bad.first().innerText()}`);
    };
    const importButton = page.getByRole("button", { name: /^Import [\d,]+ lines?$/ });
    const checkFile = async (path: string) => {
      await open(page, base, "/invoices");
      await page.setInputFiles("#file", path);
      await clickAndAwaitAction(page, page.getByRole("button", { name: "Check file" }));
      await page.getByRole("button", { name: "Check again" }).waitFor({ timeout: SLOW });
    };
    const importFile = async (path: string) => {
      await checkFile(path);
      await page.getByText(/[\d,]+ lines? in [\d,]+ invoices?/).first().waitFor({ timeout: SLOW });
    };
    const importNow = async (expect?: string) => {
      await clickAndAwaitAction(page, importButton);
      await doneImport(expect);
    };

    await importFile("samples/sales-register-oct-nov.csv");
    check((await text()).includes("Your layout") || (await text()).includes("matched by their names"), "a new layout is matched by column names and says so");
    check((await importButton.count()) === 1, "a clean file offers to import");
    check((await page.getByText("Ready to import", { exact: true }).count()) === 1, "and says it is ready to import");
    check((await page.getByRole("list", { name: "Import progress" }).getByRole("listitem").filter({ hasText: "Confirm" }).getAttribute("aria-current")) === "step", "the steps say the person is at Confirm");
    check(count(`select count(*)::int as n from public.invoice_line where tenant_id = ${tenantSql}`) === 0, "checking writes nothing");
    await shot("invoices-check");
    await importNow();
    const first = (await text()).match(/Imported ([\d,]+) lines/)?.[1];
    check(Number(first?.replace(/,/g, "")) > 1500, `layout A imports (${first} lines)`);

    await importFile("samples/sales-register-dec.xlsx");
    check(!(await text()).includes("cannot be read") && !(await text()).includes("not matched"), "layout B (Excel, title rows, other column names) reads without problems");
    await importNow();

    const lines = count(`select count(*)::int as n from public.invoice_line where tenant_id = ${tenantSql}`);
    check(lines === golden.historyLines, `all ${golden.historyLines} history lines are stored (${lines})`);

    await importFile("samples/sales-register-dec.xlsx");
    await importNow("Imported 0 lines");
    check(count(`select count(*)::int as n from public.invoice_line where tenant_id = ${tenantSql}`) === lines, "importing the same file again changes nothing");
    const mappings = count(`select count(*)::int as n from public.column_mapping where tenant_id = ${tenantSql}`);
    check(mappings === 2, `one saved mapping per layout (${mappings})`);

    await importFile("samples/sales-register-dec.xlsx");
    check((await text()).includes("confirmed this layout before"), "a layout imported before is recognised from its saved mapping");

    // ---- The evaluation run against the golden file
    await open(page, base, "/results");
    check((await text()).includes("Run a check after importing invoices"), "before any check the review page says one is still to run");
    await clickAndAwaitAction(page, page.getByRole("button", { name: "Check invoices" }));
    await page.locator("main [role=status]", { hasText: `Checked ${golden.historyLines.toLocaleString("en-IN")} lines` }).waitFor({ timeout: SLOW });
    const got: Record<string, number> = {};
    for (const r of sql(`select status || '/' || reason as k, count(*)::int as n from public.line_result where tenant_id = ${tenantSql} group by 1`)) got[String(r.k)] = Number(r.n);
    const want: Record<string, number> = { ...golden.statusCounts };
    // history only: the daily file is not imported yet
    const same = JSON.stringify(Object.entries(got).sort()) === JSON.stringify(Object.entries(want).sort());
    if (!same) {
      for (const k of new Set([...Object.keys(got), ...Object.keys(want)])) if (got[k] !== want[k]) console.log(`  differs: ${k} stored ${got[k] ?? 0}, golden ${want[k] ?? 0}`);
    }
    check(same, "the stored results match the golden file exactly, status and reason by status and reason");

    const attention = Object.entries(want).filter(([k]) => ATTENTION.includes(k.split("/")[0])).reduce((a, [, v]) => a + v, 0);
    await open(page, base, "/results");
    const views = page.getByRole("navigation", { name: "Review views" });
    const viewCount = async (label: string) => ((await views.getByRole("link", { name: new RegExp(`^${label}`) }).innerText()).match(/\d[\d,]*/)?.[0] ?? "").replace(/,/g, "");
    check((await viewCount("Needs attention")) === String(attention), `the Needs attention tab counts ${attention} lines`);
    check((await views.getByRole("link", { name: /^Needs attention/ }).getAttribute("aria-current")) === "page", "and it is the tab shown first");
    check((await ledgerRows(page).count()) === 50, "the first page of Needs attention shows 50 lines");
    check((await text()).includes(`Showing 1 to 50 of ${attention}`) && (await page.getByRole("link", { name: "Next" }).count()) === 1, "it says which lines are shown and has a next page");
    await shot("results-desktop");
    await Promise.all([page.waitForURL(/view=matches/), views.getByRole("link", { name: /^Matches/ }).click()]);
    await ledgerRows(page).first().getByText("Matches the scheme").waitFor();
    check((await ledgerRows(page).count()) === 50, "other tabs list their lines too");

    // Narrow the review by status: the form is a plain GET, so the URL carries the filter.
    await open(page, base, "/results");
    const mismatches = Object.entries(want).filter(([k]) => k.startsWith("benefit_mismatch/")).reduce((a, [, v]) => a + v, 0);
    await page.selectOption("#status", "benefit_mismatch");
    await Promise.all([page.waitForURL(/status=benefit_mismatch/), page.getByRole("button", { name: "Apply" }).click()]);
    const filteredRows = await until(() => ledgerRows(page).count(), (n) => n === mismatches);
    check(filteredRows === mismatches, `filtering by "Discount differs from the scheme" lists its ${mismatches} lines (${filteredRows})`);

    // Evidence: a line opens a panel with how it was judged and the clause it rests on.
    await open(page, base, "/results");
    const firstRow = ledgerRows(page).first();
    check(/₹/.test(await firstRow.innerText()), "a result shows its amounts");
    await Promise.all([page.waitForURL(/evidence=/), firstRow.getByRole("link", { name: /^Open evidence for/ }).click()]);
    const drawer = page.getByRole("dialog");
    await drawer.waitFor();
    const proof = (await drawer.innerText()).replace(/\s+/g, " ");
    check(/What the circular says/.test(proof) && /Page \d/.test(proof) && /₹/.test(proof), "the evidence panel shows the amounts and the clause quote with its page");
    await shot("evidence-desktop");
    await Promise.all([page.waitForURL((u) => !u.search.includes("evidence=")), drawer.getByRole("button", { name: "Close evidence" }).click()]);
    check((await page.getByRole("dialog").count()) === 0, "closing the panel returns to the same list");

    // ---- Claims. October and November were filed before; the dashboard must show the golden headline.
    const seeded = await seedSampleClaims(TENANT);
    check(seeded === golden.seededClaims.length, `${golden.seededClaims.length} earlier claims are filed (${seeded})`);
    await open(page, base, "/dashboard");
    const dash = await text();
    const h = golden.headline;
    const awaiting = golden.seededClaims
      .filter((c: { status: string }) => ["filed", "part_settled", "disputed"].includes(c.status))
      .reduce((n: number, c: { totalPaise: number; settledPaise: number }) => n + Math.max(0, c.totalPaise - c.settledPaise), 0);
    check(dash.includes(`Not yet claimed ${inr(h.notYetClaimedPaise)}`), `the dashboard headline is ${inr(h.notYetClaimedPaise)} not yet claimed`);
    check(dash.includes(`Awaiting payment ${inr(awaiting)}`), `awaiting payment: ${inr(awaiting)}`);
    check(dash.includes(`${inr(h.shortPaidPaise)} short paid`), `short paid: ${inr(h.shortPaidPaise)}`);
    // The brand table adds up to what the golden file says in total.
    const brandSums = [0, 0, 0, 0];
    for (const tr of await page.locator("#brands-title").locator("xpath=ancestor::section").locator("tbody tr").all()) {
      const cells = await tr.locator("td.num").allInnerTexts();
      cells.forEach((c, i) => (brandSums[i] += parseInr(c)));
    }
    check(brandSums[0] === h.owedPaise, `the brands' eligible amounts add up to ${inr(h.owedPaise)} (${inr(brandSums[0])})`);
    check(brandSums[1] === h.claimedPaise, `filed adds up to ${inr(h.claimedPaise)} (${inr(brandSums[1])})`);
    check(brandSums[2] === h.settledPaise, `received adds up to ${inr(h.settledPaise)} (${inr(brandSums[2])})`);
    check(brandSums[3] === h.notYetClaimedPaise, `unclaimed adds up to ${inr(h.notYetClaimedPaise)} (${inr(brandSums[3])})`);
    await shot("dashboard-desktop");

    // Prepare claims: the dialog reads what would be created, and creating replaces the drafts.
    const prepare = async () => {
      await page.getByRole("button", { name: "Prepare claims", exact: true }).click();
      const dialog = page.getByRole("dialog", { name: "Prepare claims" });
      await dialog.getByText("Reading the latest check").waitFor({ state: "detached", timeout: SLOW });
      const rows = await dialog.locator("tbody tr").count();
      await clickAndAwaitAction(page, dialog.getByRole("button", { name: /^Create \d+ draft claims?$/ }));
      await dialog.locator("[role=status]", { hasText: /draft claims? created|Nothing new/ }).waitFor({ timeout: SLOW });
      const said = await dialog.locator("[role=status]").innerText();
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "detached" });
      return { rows, said };
    };
    await open(page, base, "/claims");
    const firstBuild = await prepare();
    const drafts = sql(`select c.id, c.period, c.part, c.total_paise::bigint as total, (select count(*)::int from public.claim_line l where l.claim_id = c.id) as n from public.claim c where c.tenant_id = ${tenantSql} and c.status = 'draft'`);
    check(firstBuild.rows === drafts.length && /draft claims? created/.test(firstBuild.said), `the dialog lists the ${drafts.length} drafts it creates (${firstBuild.said})`);
    const missed = golden.neverClaimed.reduce((n: number, r: { amountPaise: number }) => n + r.amountPaise, 0);
    const draftTotal = drafts.reduce((n, d) => n + Number(d.total), 0);
    check(draftTotal + h.claimedPaise === h.owedPaise, `draft claims plus filed claims add up to everything owed (${inr(draftTotal)} drafts)`);
    check(draftTotal === h.notYetClaimedPaise, "the drafts hold exactly the not yet claimed amount");
    check(drafts.filter((d) => Number(d.part) > 1).reduce((n, d) => n + Number(d.total), 0) === missed, `the ${golden.neverClaimed.length} forgotten lines go in supplementary claims worth ${inr(missed)}`);
    check(count(`select count(*)::int as n from (select invoice_line_id from public.claim_line where tenant_id = ${tenantSql} group by 1 having count(*) > 1) x`) === 0, "no invoice line is in two claims");

    await page.reload();
    await settled(page);
    await prepare();
    const again = Number(sql(`select coalesce(sum(total_paise), 0)::bigint as n from public.claim where tenant_id = ${tenantSql} and status = 'draft'`)[0].n);
    check(again === draftTotal, "preparing again gives the same drafts");
    await page.reload();
    await settled(page);
    check((await text()).includes("Deadline passed"), "a draft past its deadline is flagged");
    await shot("claims-desktop");

    const big = drafts.filter((d) => Number(d.part) === 1).sort((a, b) => Number(b.n) - Number(a.n))[0];
    const bigId = String(sql(`select id from public.claim where tenant_id = ${tenantSql} and status = 'draft' and period = '${big.period}' and part = 1 order by total_paise desc limit 1`)[0].id);
    await open(page, base, `/claims/${bigId}`);
    const total = Number(sql(`select total_paise::bigint as t from public.claim where id = '${bigId}'`)[0].t);
    check((await text()).includes(inr(total)), "the claim page shows its total");
    await shot("claim-desktop");
    const csv = await page.request.get(`${base}/claims/${bigId}/support?format=csv`);
    const csvText = await csv.text();
    const csvRows = csvText.trim().split("\r\n");
    check(csv.ok() && csvRows.length - 2 === Number(big.n), `the CSV support sheet has one row per line (${csvRows.length - 2})`);
    check(csvRows.at(-1)!.includes(`${Math.floor(total / 100)}.${String(total % 100).padStart(2, "0")}`), "the CSV total equals the claim total");
    const xlsx = await page.request.get(`${base}/claims/${bigId}/support?format=xlsx`);
    check(xlsx.ok() && (xlsx.headers()["content-type"] ?? "").includes("spreadsheetml") && (await xlsx.body()).subarray(0, 2).toString() === "PK", "the Excel support sheet downloads as a real workbook");

    // A line in a claim opens the same evidence panel.
    await page.locator("#retailers").locator("xpath=ancestor::section").locator("summary").first().click();
    await Promise.all([page.waitForURL(/evidence=/), page.getByRole("link", { name: /^Open evidence for/ }).first().click()]);
    check(/What the circular says/.test(await page.getByRole("dialog").innerText()), "a claim line opens its evidence");
    await Promise.all([page.waitForURL((u) => !u.search.includes("evidence=")), page.getByRole("dialog").getByRole("button", { name: "Close evidence" }).click()]);

    await Promise.all([page.waitForURL(/\/summary$/), page.getByRole("link", { name: "One-page summary" }).click()]);
    await settled(page);
    check((await text()).includes(inr(total)) && (await text()).includes("By retailer"), "the one-page summary shows the total and the retailers");
    await shot("summary-desktop");

    await open(page, base, `/claims/${bigId}`);
    await clickAndAwaitAction(page, page.getByRole("button", { name: "Mark as filed" }));
    await page.getByRole("button", { name: "Save payment" }).waitFor();
    check(sql(`select status from public.claim where id = '${bigId}'`)[0].status === "filed", "a draft can be marked as filed");
    await page.fill("#paid", inr(total - 60_000).replace("₹", ""));
    await clickAndAwaitAction(page, page.getByRole("button", { name: "Save payment" }));
    await page.getByText("Short paid by ₹600").waitFor();
    check(sql(`select status from public.claim where id = '${bigId}'`)[0].status === "part_settled", "a payment below the claim makes it part paid and shows the short payment");
    await open(page, base, "/dashboard");
    const dash2 = await text();
    check(dash2.includes(`${inr(h.shortPaidPaise + 60_000)} short paid`) && dash2.includes(`Not yet claimed ${inr(h.notYetClaimedPaise - total)}`), "the dashboard moves with it: less not yet claimed, more short paid");
    await page.getByRole("navigation").getByRole("link", { name: /^Claims\b/ }).first().click();
    await page.waitForURL("**/claims");
    await settled(page);
    await prepare();
    check(sql(`select status from public.claim where id = '${bigId}'`)[0].status === "part_settled", "preparing claims again leaves a filed claim alone");

    // The claims list narrows to the claims still awaiting payment.
    await open(page, base, "/claims?status=awaiting");
    const awaitingRows = count(`select count(*)::int as n from public.claim where tenant_id = ${tenantSql} and status in ('filed', 'part_settled', 'disputed') and total_paise > settled_paise`);
    check((await ledgerRows(page).count()) === awaitingRows, `the Awaiting payment view lists the ${awaitingRows} claims with a balance`);

    // ---- The daily check
    await open(page, base, "/daily");
    await page.setInputFiles("#file", "samples/daily-check-28-dec.csv");
    await clickAndAwaitAction(page, page.getByRole("button", { name: "Check invoices" }));
    await page.locator("#result-title").waitFor({ timeout: SLOW });
    const flagged = golden.dailyCheck.filter((r: { status: string }) => ATTENTION.includes(r.status)).length;
    const matching = golden.dailyCheck.filter((r: { status: string }) => r.status === "qualifies").length;
    const headline = (await page.locator("#result-title").innerText()).replace(/\s+/g, " ");
    check(headline.includes(`${flagged} ${flagged === 1 ? "needs" : "need"} attention`), `${flagged} lines are flagged, as in the golden file (${headline})`);
    check(headline.includes(`${matching} ${matching === 1 ? "line matches" : "lines match"}`), `${matching} lines match, as in the golden file`);
    const rows2291 = page.locator("main table.ledger tbody tr", { hasText: "INV-2291" });
    let reason = "";
    for (const evidence of await rows2291.getByRole("button", { name: /^Open evidence for INV-2291/ }).all()) {
      await evidence.click();
      reason = (await page.getByRole("dialog").innerText()).replace(/\s+/g, " ");
      if (/gives 3%/.test(reason)) break;
      await page.keyboard.press("Escape");
      await page.getByRole("dialog").waitFor({ state: "detached" });
    }
    check(reason.includes("INV-2291 gives 3%") && reason.includes("Sharma Stores is at ₹61,5") && reason.includes("so the slab is 2%"), "the evidence says INV-2291 gives 3% but the slab is 2%, with the retailer's month to date");
    await shot("daily-evidence-desktop");
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "detached" });
    await shot("daily-desktop");

    // At phone width every page this check touched must fit the screen.
    await page.setViewportSize({ width: 390, height: 844 });
    for (const [name, path] of [["dashboard", "/dashboard"], ["claims", "/claims"], ["claim", `/claims/${bigId}`], ["summary", `/claims/${bigId}/summary`], ["results", "/results"], ["invoices", "/invoices"], ["catalogue", "/catalogue"], ["schemes", "/schemes"]] as const) {
      await open(page, base, path);
      const over = await overflow(page);
      check(over.length === 0, `${name} has no overflow at 390 px${over.length ? `: ${over.join(" | ")}` : ""}`);
      await shot(`${name}-mobile`);
    }
    await open(page, base, "/daily");
    await page.setInputFiles("#file", "samples/daily-check-28-dec.csv");
    await clickAndAwaitAction(page, page.getByRole("button", { name: "Check invoices" }));
    await page.locator("#result-title").waitFor({ timeout: SLOW });
    const wide = await overflow(page);
    check(wide.length === 0, `the daily check has no overflow at 390 px${wide.length ? `: ${wide.join(" | ")}` : ""}`);
    await shot("daily-mobile");
    await page.setViewportSize({ width: 1280, height: 900 });

    // Saving what was checked adds exactly its lines, after a confirmation.
    await open(page, base, "/daily");
    await page.setInputFiles("#file", "samples/daily-check-28-dec.csv");
    await clickAndAwaitAction(page, page.getByRole("button", { name: "Check invoices" }));
    await page.locator("#result-title").waitFor({ timeout: SLOW });
    check(count(`select count(*)::int as n from public.invoice_line where tenant_id = ${tenantSql}`) === lines, "checking the daily file saves nothing");
    await page.getByRole("button", { name: "Save checked invoices" }).click();
    const confirm = page.getByRole("alertdialog");
    await confirm.waitFor();
    await clickAndAwaitAction(page, confirm.getByRole("button", { name: "Confirm and save" }));
    await page.locator("main [role=status]", { hasText: "Saved 6 lines" }).waitFor({ timeout: SLOW });
    check(count(`select count(*)::int as n from public.invoice_line where tenant_id = ${tenantSql}`) === lines + 6, "saving today's invoices adds exactly their six lines");

    // ---- An unfamiliar layout: the columns are chosen by hand, then remembered
    const odd = "Dt,Vch #,Customer Ref,Goods,Nos,Free Nos,Unit Cost\n29-12-2026,INV-3001,Sharma Stores,RUSK 200G,2,0,1190.00\n29-12-2026,INV-3001,Sharma Stores,MARIE GOLD 100G,1,0,720.00\n";
    const oddFile = join(tmp, "odd-register.csv");
    writeFileSync(oddFile, odd);
    await open(page, base, "/invoices");
    await page.setInputFiles("#file", oddFile);
    await clickAndAwaitAction(page, page.getByRole("button", { name: "Check file" }));
    await page.getByText(/Choose a column for/).first().waitFor({ timeout: SLOW });
    check((await page.getByRole("button", { name: "Ask AI to suggest columns" }).count()) === 1, "an unfamiliar layout offers the AI suggestion");
    check((await importButton.count()) === 0 && (await page.getByText("Review required", { exact: true }).count()) === 1, "and cannot be imported until the columns are chosen");
    // Whether a model answers depends on the server's environment; either way nothing is applied
    // without the person looking, and the columns can still be chosen by hand.
    await clickAndAwaitAction(page, page.getByRole("button", { name: "Ask AI to suggest columns" }), 120_000);
    await page.getByRole("button", { name: "Ask AI to suggest columns" }).waitFor();
    const stored = count(`select count(*)::int as n from public.invoice where tenant_id = ${tenantSql}`);
    check(stored === count(`select count(distinct voucher_no)::int as n from public.invoice where tenant_id = ${tenantSql}`) && (await page.locator("#col_date").count()) === 1, "the AI suggestion imports nothing on its own and the columns stay editable");
    const pick = (field: string, label: string) => page.selectOption(`#col_${field}`, { label });
    await pick("date", "Dt");
    await pick("voucherNo", "Vch #");
    await pick("retailer", "Customer Ref");
    await pick("item", "Goods");
    await pick("qty", "Nos");
    await pick("freeQty", "Free Nos");
    await pick("rate", "Unit Cost");
    await clickAndAwaitAction(page, page.getByRole("button", { name: "Check again" }));
    await page.getByText(/2 lines in 1 invoice\b/).waitFor({ timeout: SLOW });
    await clickAndAwaitAction(page, page.getByRole("button", { name: "Import 2 lines" }));
    await doneImport("Imported 2 lines");
    await checkFile(oddFile);
    await page.getByText("confirmed this layout before").waitFor();
    check(true, "the hand-chosen columns are remembered for that layout");

    // ---- A stock item the catalogue does not have
    const unknownFile = join(tmp, "unknown-item.csv");
    writeFileSync(unknownFile, "Date,Particulars,Voucher No.,Stock Item,Qty,Rate\n29-12-2026,Sharma Stores,INV-3002,MYSTERY BISCUIT 77G,2,100.00\n");
    await checkFile(unknownFile);
    await page.getByText(/not matched to your catalogue/).first().waitFor();
    check((await importButton.count()) === 0, "a file with an unknown stock item cannot be imported");
    check((await page.getByText("MYSTERY BISCUIT 77G").count()) > 0, "and the unmatched item is named");

    check(problems.length === 0, `no page errors or server errors${problems.length ? `: ${problems.join(" | ")}` : ""}`);
  } finally {
    await browser.close();
    cleanUp([email]);
  }
  finish();
}

main().catch((e) => {
  console.error("import-check aborted:", e instanceof Error ? e.message : e);
  try {
    deleteTenants(TENANT);
  } catch {}
  process.exit(2);
});
