// Drives the running local app (`aws amplifygen3 local run`) through circular intake in a browser:
// import the item master (check, then import), upload circulars, review and confirm rule cards, make
// a new version. The local app has no model configured, so an upload fails closed into the manual
// form; the "read by the model" drafts are saved with the same code that saves a real reading.
// Start the app with OPENROUTER_API_KEY= so that no real model is called. Deletes its users and
// tenants after. Local only.
import { seedReadDraft } from "./seed-read-draft";
import {
  clickAndAwaitAction, count, deleteTenants, deleteUsers, flat, importItemMaster, launch, localEnv, localStack, open, overflow, reporter,
  requireLocal, screenshots, settled, signUpAndSetUp, SLOW, watch,
} from "./lib/check-kit";
import type { Page } from "playwright-core";

const { local, base } = localStack();
requireLocal("intake-check", base);
localEnv(local.endpoint);
const { check, finish } = reporter();
const TENANT = `Intake Check Distributors ${Date.now()}`;
const tenantSql = `(select id from public.tenant where name = '${TENANT}')`;
const UUID = "[0-9a-f-]{36}";

const confirmButton = (page: Page) => page.getByRole("button", { name: "Confirm rule version" });

function cleanUp(emails: string[]) {
  // The distributor first: its circulars point at the user who uploaded them.
  deleteTenants(TENANT, `${TENANT} Other`);
  deleteUsers(emails);
}

// Writes one field of the open rule card by hand and waits until the card shows it.
async function enter(page: Page, key: string, value: string, kind: "text" | "select" = "text") {
  const field = page.locator(`#field-${key}`);
  const details = field.locator("details");
  if (!(await details.evaluate((d) => (d as HTMLDetailsElement).open))) await field.locator("summary").click();
  if (kind === "select") await page.selectOption(`#raw-${key}`, value);
  else await page.fill(`#raw-${key}`, value);
  await clickAndAwaitAction(page, field.getByRole("button", { name: "Save", exact: true }));
  await field.getByText("Entered manually", { exact: true }).waitFor();
}

// Ticks "I checked it, it is right" until none is left. Each tick is a server round trip, so wait
// for the number of ticks still offered to go down before the next one.
async function tickEverything(page: Page) {
  const ticks = page.getByRole("button", { name: /^(I checked it, it is right|Keep this value)$/ });
  for (let left = await ticks.count(); left > 0; left = await ticks.count()) {
    await clickAndAwaitAction(page, ticks.first());
    await page.waitForFunction(
      ([n]) => [...document.querySelectorAll("button")].filter((b) => /^(I checked it, it is right|Keep this value)$/.test(b.textContent?.trim() ?? "")).length < n,
      [left],
      { timeout: SLOW },
    );
  }
}

async function main() {
  const other = `intake-check-other-${Date.now()}@example.com`;
  const email = `intake-check-${Date.now()}@example.com`;
  const password = "intake-check-password";
  const browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const problems = watch(page);
    const shot = screenshots(page);

    await signUpAndSetUp(page, base, email, password, TENANT);

    // ---- Catalogue: check first, then import
    await open(page, base, "/catalogue");
    await page.setInputFiles("#file", "samples/item-master.csv");
    await clickAndAwaitAction(page, page.getByRole("button", { name: "Check file" }));
    await page.getByText(/60 items in 3 brands can be imported/).waitFor();
    check((await page.locator("main table.ledger tbody tr").count()) > 0, "checking the item master shows a preview of its items");
    check((await page.getByRole("list", { name: "Import progress" }).getByRole("listitem").filter({ hasText: "Confirm" }).getAttribute("aria-current")) === "step", "the steps say the person is at Confirm");
    check(count(`select count(*)::int as n from public.sku where tenant_id = ${tenantSql}`) === 0, "checking writes nothing");
    await page.getByRole("button", { name: "Cancel" }).click();
    await page.getByText(/can be imported/).waitFor({ state: "detached" });
    check(count(`select count(*)::int as n from public.sku where tenant_id = ${tenantSql}`) === 0, "cancelling after the check leaves the catalogue as it was");

    await importItemMaster(page, base, "samples/item-master.csv", 60);
    await open(page, base, "/catalogue");
    const brandOptions = await page.locator('select[name=brand] option').allInnerTexts();
    check(["Sunrise Biscuits", "Nirmal Dairy", "Kiran Home Care"].every((b) => brandOptions.includes(b)), "the item master import creates the three brands");
    check((await flat(page)).includes("60 items in 3 brands"), "and 60 items");
    await page.locator('input[name=q]').fill("Cream Sandwich");
    await Promise.all([page.waitForURL(/q=Cream/), page.getByRole("button", { name: "Search", exact: true }).click()]);
    await settled(page);
    check((await page.locator("main table.ledger tbody tr").count()) > 0 && (await flat(page)).includes("items"), "searching the catalogue finds an item by name");

    await importItemMaster(page, base, "samples/item-master.csv", 60);
    check(count(`select count(*)::int as n from public.sku where tenant_id = ${tenantSql}`) === 60, "importing the same file twice does not duplicate items");

    // ---- Upload with no model configured: fails closed into the manual form
    await open(page, base, "/schemes");
    await page.getByRole("button", { name: "Upload circular" }).click();
    const dialog = page.getByRole("dialog", { name: "Upload circular" });
    await dialog.waitFor();
    await dialog.locator("#brandId").selectOption({ label: "Sunrise Biscuits" });
    await dialog.locator("#file").setInputFiles("samples/circulars/sunrise-cream-nov-REVISED.pdf");
    await Promise.all([page.waitForURL(new RegExp(`/schemes/${UUID}\\?ai=model_failed`), { timeout: SLOW }), dialog.getByRole("button", { name: "Read circular" }).click()]);
    await settled(page);
    check((await flat(page)).includes("The AI service is not available"), "with no model configured the upload opens the manual form and says why");
    check((await page.locator("li[id^=field-]").count()) === 0, "nothing is invented when the model is unavailable");
    check(await confirmButton(page).isDisabled(), "an empty card cannot be confirmed");

    await page.selectOption("#type", "flat_percent");
    await clickAndAwaitAction(page, page.getByRole("button", { name: "Set type" }));
    await page.locator("#field-percent").waitFor();
    await enter(page, "schemeCode", "SUN-NOV-14");
    await enter(page, "validFrom", "2026-11-09");
    await enter(page, "validTo", "2026-11-30");
    await enter(page, "coveredSkus", "Cream Sandwich");
    await enter(page, "percent", "3");
    await enter(page, "valueBasis", "pre_gst", "select");
    await enter(page, "combinable", "no", "select");
    await page.reload();
    await settled(page);
    check((await page.locator("#blockers-heading").count()) === 0 && (await confirmButton(page).isEnabled()), "a hand-entered card can be confirmed once complete and mapped");
    check(/\d+ of \d+ fields checked/.test(await flat(page)), "the card counts how many fields are checked");
    await shot("manual-rule-card");
    await clickAndAwaitAction(page, confirmButton(page));
    await page.waitForURL("**/schemes?confirmed=1");
    await settled(page);
    let list = await flat(page);
    check(list.includes("SUN-NOV-14") && list.includes("Confirmed"), "confirming lists the scheme as confirmed");

    // ---- A model reading of a text PDF
    const slabId = await seedReadDraft(TENANT, "sun-dec-slab", "Sunrise Biscuits", false);
    await open(page, base, `/schemes/${slabId}`);
    const marks = await page.locator("mark.quote-verified").count();
    check(marks >= 6, `the circular text marks the quotes in place (${marks} marks)`);
    const anchors = await page.locator("[id^=quote-]").count();
    const links = await page.locator("a:has-text('Show in circular')").count();
    check(anchors >= links && links >= 8, `every field links to its quote (${links} links, ${anchors} anchors)`);
    const matched = await page.locator("li[id^=field-]").getByText("Source matched", { exact: true }).count();
    check(matched >= 8, `every field read from the PDF says its source matched (${matched})`);
    check(await confirmButton(page).isEnabled(), "a clean reading can be confirmed straight away");
    check((await flat(page)).includes("Nothing left to review"), "and says there is nothing left to review");
    const wideDesktop = await overflow(page);
    check(wideDesktop.length === 0, `the rule card has no horizontal overflow on desktop${wideDesktop.length ? `: ${wideDesktop.join(" | ")}` : ""}`);
    await shot("rule-card-pdf-desktop");

    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, base, `/schemes/${slabId}`);
    const wide = await overflow(page);
    check(wide.length === 0, `the rule card has no horizontal overflow at 390 px${wide.length ? `: ${wide.join(" | ")}` : ""}`);
    await shot("rule-card-pdf-mobile");
    // On a phone the fields and the circular are tabs, and a quote link opens the circular's tab.
    check(await page.locator("#pane-circular").isHidden(), "on a phone the circular starts behind its tab");
    await page.locator("a:has-text('Show in circular')").first().click();
    await page.locator("#pane-circular").waitFor({ state: "visible" });
    check(await page.locator("mark.quote-verified").first().isVisible(), "following Show in circular opens the circular and shows the quotation");
    await page.getByRole("tab", { name: "Fields" }).click();
    await page.locator("#pane-fields").waitFor({ state: "visible" });
    await page.setViewportSize({ width: 1280, height: 900 });
    await settled(page);

    await clickAndAwaitAction(page, confirmButton(page));
    await page.waitForURL("**/schemes?confirmed=1");
    await settled(page);
    await page.getByRole("link", { name: "SUN-DEC-SLAB" }).first().click();
    await page.waitForURL(new RegExp(`/schemes/${UUID}$`));
    await settled(page);
    check((await confirmButton(page).count()) === 0 && (await page.getByRole("button", { name: "Edit as a new version" }).count()) === 1, "a confirmed version offers only a new version, no edits");
    const confirmedPath = new URL(page.url()).pathname;
    await Promise.all([
      page.waitForURL((u) => u.pathname !== confirmedPath && new RegExp(`/schemes/${UUID}$`).test(u.pathname)),
      page.getByRole("button", { name: "Edit as a new version" }).click(),
    ]);
    await settled(page);
    check((await flat(page)).includes("SUN-DEC-SLAB v2") && (await confirmButton(page).isEnabled()), "editing makes version 2 as a draft with the same values");
    const slabs = page.locator("#field-slabs");
    if (!(await slabs.locator("details").evaluate((d) => (d as HTMLDetailsElement).open))) await slabs.locator("summary").click();
    await page.fill("#raw-slabs", "50000 2\n100000 4");
    await clickAndAwaitAction(page, slabs.getByRole("button", { name: "Save", exact: true }));
    await slabs.getByText("₹1,00,000 and above: 4%").waitFor();
    await page.reload();
    await settled(page);
    const edited = await flat(page, "#field-slabs");
    check(edited.includes("₹1,00,000 and above: 4%") && /Entered manually|Confirmed/.test(edited), "an edited field says it was entered by the person");
    // Version 2 can be compared with version 1: only the slabs differ.
    await Promise.all([page.waitForURL(/compare=/), page.getByRole("link", { name: "Compare with v1" }).click()]);
    await settled(page);
    const compared = await flat(page, "#compare-heading >> xpath=ancestor::section");
    check(compared.includes("Slabs") && compared.includes("₹1,00,000 and above: 4%") && !compared.includes("Scheme code"), "comparing with version 1 lists only the field that changed");
    await clickAndAwaitAction(page, confirmButton(page));
    await page.waitForURL("**/schemes?confirmed=1");
    await settled(page);
    check((await page.getByRole("link", { name: "SUN-DEC-SLAB" }).count()) === 2, "both versions of the scheme are kept");

    // ---- A model reading of a photo: its fields need a person's check
    const photoId = await seedReadDraft(TENANT, "kir-dw-q4", "Kiran Home Care", true);
    await open(page, base, `/schemes/${photoId}`);
    check(await confirmButton(page).isDisabled(), "a photo reading cannot be confirmed before the person checks it");
    const needReview = await page.locator("li[id^=field-]").getByText("Needs review", { exact: true }).count();
    check(needReview > 0 && (await page.getByRole("button", { name: "I checked it, it is right" }).count()) > 0, `the card marks the fields read from the picture as needing review (${needReview})`);
    await shot("rule-card-photo");
    await tickEverything(page);
    await page.reload();
    await settled(page);
    for (const [key, value] of [["valueBasis", "pre_gst"], ["combinable", "no"]] as const) {
      const field = page.locator(`#field-${key}`);
      if (!(await field.locator("details").evaluate((d) => (d as HTMLDetailsElement).open))) await field.locator("summary").click();
      await page.selectOption(`#raw-${key}`, value);
      await clickAndAwaitAction(page, field.getByRole("button", { name: "Save", exact: true }));
      await field.getByText("Entered manually", { exact: true }).waitFor();
    }
    await page.reload();
    await settled(page);
    check(await confirmButton(page).isEnabled(), "after checking every field and answering both questions the photo card can be confirmed");
    await clickAndAwaitAction(page, confirmButton(page));
    await page.waitForURL("**/schemes?confirmed=1");
    await settled(page);

    // ---- A type the app does not support
    const unsupportedId = await seedReadDraft(TENANT, "nir-display", "Nirmal Dairy", false);
    await open(page, base, `/schemes/${unsupportedId}`);
    check((await flat(page)).includes("does not describe a scheme type"), "an unsupported circular says so");
    await Promise.all([page.waitForURL(/\/schemes$/), clickAndAwaitAction(page, page.getByRole("button", { name: "Save as not supported yet" }))]);
    await settled(page);
    check((await flat(page)).includes("Not supported yet"), "it is listed as not supported yet");
    await page.getByRole("button", { name: /^Not supported yet/ }).click();
    check((await page.getByRole("button", { name: /^Not supported yet/ }).getAttribute("aria-pressed")) === "true" && (await page.locator("main table.ledger tbody tr").count()) === 1, "the list can be narrowed to the schemes not supported yet");
    await page.getByRole("button", { name: /^All/ }).click();
    list = await flat(page);
    check(list.includes("SUN-NOV-14") && list.includes("SUN-DEC-SLAB") && /Needs review 0/.test(list), "all schemes are listed again, none waiting for review");
    await open(page, base, "/schemes");
    await shot("schemes-list");

    // ---- Another tenant cannot open these versions
    const stranger = await browser.newPage();
    watch(stranger, "other");
    await signUpAndSetUp(stranger, base, other, password, `${TENANT} Other`);
    const res = await stranger.goto(`${base}/schemes/${slabId}`);
    await stranger.getByRole("heading", { level: 1 }).first().waitFor();
    // The workspace streams, so the status can already be 200 when the not-found page replaces the
    // card; either way the card itself must not be there.
    const seen = (await stranger.locator("body").innerText()).replace(/\s+/g, " ");
    check(
      (res?.status() === 404 || (await stranger.locator('meta[name=robots][content*=noindex]').count()) > 0) &&
        seen.includes("That page does not exist") && !seen.includes("SUN-DEC-SLAB") && !seen.includes("Sunrise Biscuits"),
      `a distributor from another tenant gets the not-found page for this rule card (status ${res?.status()})`,
    );

    check(problems.length === 0, `no page errors or server errors${problems.length ? `: ${problems.join(" | ")}` : ""}`);
  } finally {
    await browser.close();
    cleanUp([email, other]);
  }
  finish();
}

main().catch((e) => {
  console.error("intake-check aborted:", e instanceof Error ? e.message : e);
  try {
    cleanUp([]);
  } catch {}
  process.exit(2);
});
