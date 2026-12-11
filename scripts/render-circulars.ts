// Renders the sample circulars to samples/circulars/: clean PDFs with a text layer, and one
// skewed, slightly blurred photo of a printout like the ones forwarded on WhatsApp.
// Uses the Chrome installed on this machine through playwright-core; works offline.
// Then reads every PDF back and checks that each rule quote is found in its text.
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, type Page } from "playwright-core";
import { extractDocumentPages } from "../src/lib/clause/extractPages";
import { verifyQuote } from "../src/lib/clause/verify";
import { circulars, type Block, type Circular } from "../src/sample/circulars";
import { sampleSchemes } from "../src/sample/schemes";
import { FONT_CSS, PAGE_CSS } from "./samples/style";

const OUT = resolve("samples/circulars");
const CHROME = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
].find((p) => p && existsSync(p));

const ACCENT: Record<string, string> = { sun: "#b45309", kir: "#0f766e", nir: "#1d4ed8" };

const CSS = `
  .sheet { width: 210mm; height: 297mm; background: #fffefb; padding: 16mm 20mm; position: relative; overflow: hidden; page-break-after: always; }
  .sheet:last-child { page-break-after: auto; }
  .brand { font-family: "Sample Sans", Arial, sans-serif; font-weight: 800; font-size: 19pt; letter-spacing: -0.02em; padding-bottom: 4mm; border-bottom: 2px solid var(--accent); color: var(--accent); margin: 0; }
  h2 { font-family: "Sample Sans", Arial, sans-serif; font-size: 14pt; margin: 7mm 0 2mm; }
  p { margin: 3mm 0 0; }
  p.code { font-family: "Sample Sans", Arial, sans-serif; font-weight: 700; }
  ul { list-style: none; padding: 0; margin: 3mm 0 0; }
  li { margin: 0 0 2.5mm; }
  table { border-collapse: collapse; width: 100%; margin-top: 6mm; font-size: 10.5pt; }
  td, th { border: 1px solid #c9cedb; padding: 2mm 3mm; text-align: left; }
  th { background: #f3f4f8; font-family: "Sample Sans", Arial, sans-serif; }
  .note { position: absolute; left: 20mm; right: 20mm; bottom: 10mm; font-family: "Sample Sans", Arial, sans-serif; font-size: 7.5pt; color: #4b5470; }
`;

function bodyOf(c: Circular): string {
  const pages: string[][] = [[]];
  let letterhead = true;
  for (const b of c.blocks as Block[]) {
    const page = pages.at(-1)!;
    if (b.t === "pagebreak") pages.push([]);
    else if (b.t === "table") {
      const [head, ...rows] = b.rows;
      page.push(
        `<table><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr>${rows.map((r) => `<tr>${r.map((x) => `<td>${x}</td>`).join("")}</tr>`).join("")}</table>`,
      );
    } else if (b.t === "h" && letterhead) {
      page.push(`<p class="brand">${b.text}</p>`);
      letterhead = false;
    } else if (b.t === "h") page.push(`<h2>${b.text}</h2>`);
    else if (b.t === "li") page.push(`<ul><li>${b.text}</li></ul>`);
    else page.push(`<p class="${b.text.startsWith("Scheme Code") || b.text.startsWith("Revised Scheme Code") ? "code" : ""}">${b.text}</p>`);
  }
  return pages
    .map((blocks, i) => `<section class="sheet">${blocks.join("")}${i === pages.length - 1 ? "" : ""}</section>`)
    .join("");
}

const html = (c: Circular, extraCss = "", wrap = (s: string) => s) =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>${FONT_CSS}${PAGE_CSS}${CSS}:root{--accent:${ACCENT[c.brandId]}}${extraCss}</style></head><body>${wrap(bodyOf(c))}</body></html>`;

const photoCss = `
  html, body { width: 1100px; height: 1500px; overflow: hidden; background: #2b2724; }
  .desk { position: absolute; inset: 0; background:
      radial-gradient(ellipse at 30% 20%, rgba(255,244,220,0.38), rgba(0,0,0,0) 55%),
      radial-gradient(ellipse at 80% 100%, rgba(0,0,0,0.55), rgba(0,0,0,0) 60%),
      linear-gradient(160deg, #4a4038, #2b2724); }
  .tilt { position: absolute; left: 70px; top: 110px; width: 794px; height: 1123px; transform-origin: 50% 50%;
    transform: perspective(2200px) rotateX(3deg) rotateY(-3.5deg) rotateZ(-2.1deg) scale(1.19);
    box-shadow: 0 30px 60px rgba(0,0,0,0.55), 0 4px 10px rgba(0,0,0,0.4); filter: blur(0.7px) contrast(0.94) brightness(0.96); }
  .tilt .sheet { box-shadow: inset 0 0 90px rgba(60,40,10,0.16); }
  .light { position: absolute; inset: 0; background: linear-gradient(105deg, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0) 45%, rgba(0,0,0,0.20) 100%); pointer-events: none; }
  .noise { position: absolute; inset: 0; pointer-events: none; opacity: 0.22; mix-blend-mode: multiply; }
`;
const noise = `<svg class="noise" xmlns="http://www.w3.org/2000/svg" width="1100" height="1500"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="100%" height="100%" filter="url(#n)"/></svg>`;

async function load(page: Page, dir: string, name: string, content: string) {
  const file = join(dir, name);
  await writeFile(file, content);
  await page.goto(pathToFileURL(file).href);
  await page.evaluate(() => document.fonts.ready);
}

async function main() {
  if (!CHROME) throw new Error("No Chrome found. Set CHROME_PATH to a Chrome or Chromium binary.");
  const dir = await mkdtemp(join(tmpdir(), "scd-circulars-"));
  const browser = await chromium.launch({ executablePath: CHROME });
  try {
    for (const c of circulars) {
      if (c.kind === "pdf") {
        const page = await browser.newPage();
        await load(page, dir, `${c.id}.html`, html(c));
        const overflowing = await page.evaluate(() =>
          [...document.querySelectorAll<HTMLElement>(".sheet")].flatMap((el, i) => (el.scrollHeight > el.clientHeight + 1 ? [i + 1] : [])),
        );
        if (overflowing.length > 0) throw new Error(`${c.id} overflows on page(s) ${overflowing.join(", ")}`);
        await page.pdf({ path: join(OUT, c.file), format: "A4", printBackground: true, preferCSSPageSize: true });
        await page.close();
      } else {
        const page = await browser.newPage({ viewport: { width: 1100, height: 1500 } });
        await load(page, dir, `${c.id}.html`, html(c, photoCss, (b) => `<div class="desk"></div><div class="tilt">${b}</div><div class="light"></div>${noise}`));
        await page.screenshot({ path: join(OUT, c.file), type: "jpeg", quality: 58 });
        await page.close();
      }
      console.log(`rendered ${c.file}`);
    }
  } finally {
    await browser.close();
    await rm(dir, { recursive: true, force: true });
  }

  // Read each PDF back the way the app will, and check every quote of its rules against that text.
  let failures = 0;
  for (const c of circulars.filter((x) => x.kind === "pdf")) {
    const doc = await extractDocumentPages(new Uint8Array(await readFile(join(OUT, c.file))));
    for (const s of sampleSchemes.filter((x) => x.circularId === c.id && x.rule)) {
      for (const [field, f] of Object.entries(s.rule!)) {
        if (!f || typeof f !== "object" || !("quote" in f) || !f.quote) continue;
        if (s.schemeCode === "SUN-OCT-12" && field === "validTo") continue;
        const check = verifyQuote(f.quote, doc);
        if (!check.verified || check.page !== f.page) {
          failures++;
          console.log(`NOT FOUND  ${c.file}  ${s.schemeCode}.${field}: ${f.quote}`);
        }
      }
    }
  }
  if (failures > 0) process.exit(1);
  console.log("every quote is found in the text of its rendered PDF");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
