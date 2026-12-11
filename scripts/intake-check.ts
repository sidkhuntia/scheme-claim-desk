// Drives the running local app (`aws amplifygen3 local run`) through circular intake in Chrome:
// import the item master, upload circulars, review and confirm rule cards, make a new version.
// The local app has no model configured, so an upload fails closed into the manual form; the
// "read by the model" drafts are saved with the same code that saves a real reading.
// Deletes its user and tenant after. Local only.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { chromium, type Page } from "playwright-core";

const local = JSON.parse(readFileSync("amplify.local.json", "utf8")).local;
const base = process.env.APP_URL ?? `http://localhost:${local.frontend_port}`;
if (!/^http:\/\/localhost[:/]/.test(base)) {
  console.error(`refusing to run against ${base}: intake-check creates and deletes users, local only`);
  process.exit(2);
}
process.env.AMPLIFY_BACKEND_URL = local.endpoint;
process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY = "hpk_v1.local";
process.env.AWS_ACCESS_KEY_ID = "local";
process.env.AWS_SECRET_ACCESS_KEY = "local";
process.env.AWS_REGION = "us-east-1";
delete process.env.AWS_PROFILE;

const chrome = [process.env.CHROME_PATH, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find((p) => p && existsSync(p));
const shots = process.env.SHOTS_DIR;
const TENANT = "Intake Check Distributors";
let failures = 0;
const check = (ok: boolean, label: string) => {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
};
const text = async (page: Page) => (await page.textContent("main")) ?? "";

async function seedReadDraft(circularId: string, brandName: string, transcribe: boolean) {
  const { adminClient } = await import("../src/lib/admin");
  const { buildDraft } = await import("../src/intake/draft");
  const { normaliseReading } = await import("../src/intake/wire");
  const { startState } = await import("../src/intake/state");
  const { circular, modelAnswer } = await import("../src/intake/__fixtures__/circulars");
  const { skus } = await import("../src/sample/catalogue");

  const admin = adminClient();
  const c = circular(circularId);
  const tenant = (await admin.from("tenant").select("id").eq("name", TENANT).limit(1)).data as { id: string }[];
  const brand = (await admin.from("brand").select("id, name").eq("tenant_id", tenant[0].id).eq("name", brandName).limit(1)).data as { id: string; name: string }[];
  const rows = (await admin.from("sku").select("id, code").eq("brand_id", brand[0].id)).data as { id: string; code: string }[];
  const catalogue = rows.map((r) => ({ id: r.id, name: skus.find((s) => s.id === r.code)!.name }));

  const draft = buildDraft(normaliseReading(modelAnswer(circularId, transcribe)), c.document);
  const state = startState(draft, { catalogue, brandName });
  const pages = !c.document.hasTextLayer && draft.transcript ? [{ page: 1, text: draft.transcript }] : c.document.pages;

  const circ = await admin.from("circular").insert({
    tenant_id: tenant[0].id, brand_id: brand[0].id, file_name: `${circularId}.sample`, content_type: c.contentType,
    pages, has_text_layer: c.document.hasTextLayer, status: "read", uploaded_by: (await admin.from("membership").select("user_id").eq("tenant_id", tenant[0].id).limit(1)).data![0].user_id,
  }).select("id");
  const circId = (circ.data as { id: string }[])[0].id;
  const code = (draft.fields.schemeCode?.value as string | undefined) ?? `UNREAD-${circId.slice(0, 8)}`;
  const scheme = await admin.from("scheme").insert({ tenant_id: tenant[0].id, brand_id: brand[0].id, scheme_code: code }).select("id");
  const ver = await admin.from("scheme_rule_version").insert({
    tenant_id: tenant[0].id, scheme_id: (scheme.data as { id: string }[])[0].id, circular_id: circId, version: 1,
    status: "draft", scheme_type: draft.type, draft: state.draft, mapping: state.mapping,
  }).select("id");
  return (ver.data as { id: string }[])[0].id;
}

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
  const email = `intake-check-${Date.now()}@example.com`;
  const password = "intake-check-password";
  const browser = await chromium.launch({ executablePath: chrome });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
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

    // Catalogue
    await page.goto(`${base}/catalogue`);
    await page.setInputFiles("#file", "samples/item-master.csv");
    await page.click("main button[type=submit]");
    await page.waitForSelector("text=Imported 60 items");
    await page.reload();
    check((await text(page)).includes("Sunrise Biscuits") && (await text(page)).includes("Nirmal Dairy"), "the item master import creates the three brands and 60 items");
    await page.goto(`${base}/catalogue`);
    await page.setInputFiles("#file", "samples/item-master.csv");
    await page.click("main button[type=submit]");
    await page.waitForSelector("text=Imported 60 items");
    const count = JSON.parse(execFileSync("aws", ["amplifygen3", "local", "db", "query", `select count(*)::int as n from public.sku where tenant_id = (select id from public.tenant where name = '${TENANT}')`]).toString().split("\n").filter((l) => l.startsWith("[")).pop()!)[0].n;
    check(Number(count) === 60, "importing the same file twice does not duplicate items");

    // Upload with no model configured: fails closed into the manual form
    await page.goto(`${base}/schemes`);
    await page.selectOption("#brandId", { label: "Sunrise Biscuits" });
    await page.setInputFiles("#file", "samples/circulars/sunrise-cream-nov-REVISED.pdf");
    await page.click("main button[type=submit]");
    await page.waitForURL(/\/schemes\/[0-9a-f-]{36}\?ai=model_failed/);
    check((await text(page)).includes("AI service is not available"), "with no model configured the upload opens the manual form and says why");
    check((await page.locator("#fields-heading").count()) === 0, "nothing is invented when the model is unavailable");
    check(!(await page.locator("button:has-text('Confirm rule version')").isEnabled()), "an empty card cannot be confirmed");

    await page.selectOption("#type", "flat_percent");
    await page.click("button:has-text('Set type')");
    await page.waitForSelector("#field-percent");
    const open = async (key: string) => {
      if (!(await page.locator(`#field-${key} details`).evaluate((d) => (d as HTMLDetailsElement).open))) {
        await page.click(`#field-${key} summary`);
      }
    };
    const enter = async (key: string, value: string, kind: "text" | "select" = "text") => {
      await open(key);
      if (kind === "select") await page.selectOption(`#raw-${key}`, value);
      else await page.fill(`#raw-${key}`, value);
      await page.click(`#field-${key} button:has-text('Save')`);
      await page.waitForTimeout(400);
    };
    await enter("schemeCode", "SUN-NOV-14");
    await enter("validFrom", "2026-11-09");
    await enter("validTo", "2026-11-30");
    await enter("coveredSkus", "Cream Sandwich");
    await enter("percent", "3");
    await enter("valueBasis", "pre_gst", "select");
    await enter("combinable", "no", "select");
    await page.reload();
    check(!(await text(page)).includes("Some items") && (await page.locator("button:has-text('Confirm rule version')").isEnabled()), "a hand-entered card can be confirmed once complete and mapped");
    await shot("manual-rule-card");
    await page.click("button:has-text('Confirm rule version')");
    await page.waitForURL("**/schemes?confirmed=1");
    check((await text(page)).includes("SUN-NOV-14") && (await text(page)).includes("Confirmed"), "confirming lists the scheme as confirmed");

    // A model reading of a text PDF
    const slabId = await seedReadDraft("sun-dec-slab", "Sunrise Biscuits", false);
    await page.goto(`${base}/schemes/${slabId}`);
    const marks = await page.locator("mark.quote-verified").count();
    check(marks >= 6, `the circular text marks the quotes in place (${marks} marks)`);
    const anchors = await page.locator("[id^=quote-]").count();
    const links = await page.locator("a:has-text('Show in circular')").count();
    check(anchors >= links && links >= 8, `every field links to its quote (${links} links, ${anchors} anchors)`);
    check((await page.locator("text=Found in the circular").count()) >= 8, "every field read from the PDF says it was found in the circular");
    check(await page.locator("button:has-text('Confirm rule version')").isEnabled(), "a clean reading can be confirmed straight away");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    check(!overflow, "the rule card has no horizontal overflow on desktop");
    await shot("rule-card-pdf-desktop");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${base}/schemes/${slabId}`);
    const wide = await page.evaluate(() =>
      [...document.querySelectorAll("body *")]
        .filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1)
        .slice(0, 5)
        .map((e) => `${e.tagName.toLowerCase()}.${String(e.className).slice(0, 60)} right=${Math.round(e.getBoundingClientRect().right)}`),
    );
    check(wide.length === 0, `the rule card has no horizontal overflow at 390 px${wide.length ? `: ${wide.join(" | ")}` : ""}`);
    await shot("rule-card-pdf-mobile");
    await page.setViewportSize({ width: 1280, height: 900 });

    await page.click("button:has-text('Confirm rule version')");
    await page.waitForURL("**/schemes?confirmed=1");
    await page.click("a:has-text('SUN-DEC-SLAB')");
    await page.waitForURL(/\/schemes\/[0-9a-f-]{36}$/);
    check(!(await page.locator("button:has-text('Confirm rule version')").count()) && (await page.locator("button:has-text('Edit as a new version')").count()) === 1, "a confirmed version offers only a new version, no edits");
    const confirmedPath = new URL(page.url()).pathname;
    await page.click("button:has-text('Edit as a new version')");
    await page.waitForURL((u) => u.pathname !== confirmedPath && /\/schemes\/[0-9a-f-]{36}$/.test(u.pathname));
    check((await text(page)).includes("v2") && (await page.locator("button:has-text('Confirm rule version')").isEnabled()), "editing makes version 2 as a draft with the same values");
    await open("slabs");
    await page.fill("#raw-slabs", "50000 2\n100000 4");
    await page.click("#field-slabs button:has-text('Save')");
    await page.waitForTimeout(500);
    await page.reload();
    check((await text(page)).includes("₹1,00,000 and above: 4%") && (await text(page)).includes("Entered or confirmed by you"), "an edited field says it was entered by the person");
    await page.click("button:has-text('Confirm rule version')");
    await page.waitForURL("**/schemes?confirmed=1");
    const versions = (await text(page)).match(/SUN-DEC-SLAB\s*v\d/g) ?? [];
    check(versions.length === 2, "both versions of the scheme are kept");

    // A model reading of a photo: its fields need a person's check
    const photoId = await seedReadDraft("kir-dw-q4", "Kiran Home Care", true);
    await page.goto(`${base}/schemes/${photoId}`);
    check(!(await page.locator("button:has-text('Confirm rule version')").isEnabled()), "a photo reading cannot be confirmed before the person checks it");
    check((await text(page)).includes("was read from a picture"), "the card says which fields came from the picture");
    await shot("rule-card-photo");
    for (let i = 0; i < 12; i++) {
      const tick = page.locator("button:has-text('I checked it, it is right')").first();
      if (!(await tick.count())) break;
      await tick.click();
      await page.waitForTimeout(500);
    }
    await open("valueBasis");
    await page.selectOption("#raw-valueBasis", "pre_gst");
    await page.click("#field-valueBasis button:has-text('Save')");
    await page.waitForTimeout(500);
    await open("combinable");
    await page.selectOption("#raw-combinable", "no");
    await page.click("#field-combinable button:has-text('Save')");
    await page.waitForTimeout(500);
    await page.reload();
    check(await page.locator("button:has-text('Confirm rule version')").isEnabled(), "after checking every field and answering both questions the photo card can be confirmed");
    await page.click("button:has-text('Confirm rule version')");
    await page.waitForURL("**/schemes?confirmed=1");

    // A type the app does not support
    const unsupportedId = await seedReadDraft("nir-display", "Nirmal Dairy", false);
    await page.goto(`${base}/schemes/${unsupportedId}`);
    check((await text(page)).includes("does not describe a scheme type"), "an unsupported circular says so");
    await page.click("button:has-text('Save as not supported yet')");
    await page.waitForURL("**/schemes");
    check((await text(page)).includes("Not supported yet"), "it is listed as not supported yet");

    // Another tenant cannot open these versions
    const stranger = await browser.newPage();
    const other = `intake-check-other-${Date.now()}@example.com`;
    await stranger.goto(`${base}/sign-up`);
    await stranger.fill("#email", other);
    await stranger.fill("#password", password);
    await stranger.click("main button[type=submit]");
    await stranger.waitForURL("**/setup");
    await stranger.fill("#name", `${TENANT} Other`);
    await stranger.click("main button[type=submit]");
    await stranger.waitForURL("**/dashboard");
    const res = await stranger.goto(`${base}/schemes/${slabId}`);
    check(res?.status() === 404, "a distributor from another tenant gets a 404 for this rule card");
    cleanUp([other]);
  } finally {
    await browser.close();
    cleanUp([email]);
  }
  console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("intake-check aborted:", e instanceof Error ? e.message : e);
  process.exit(2);
});
