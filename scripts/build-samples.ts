// Writes the sample files to samples/: item master, sales registers, golden file and the
// expected circular readings. Circulars are rendered by scripts/render-circulars.ts.
import { mkdir, writeFile } from "node:fs/promises";
import { buildGolden } from "../src/sample/golden";
import { buildSample } from "../src/sample/invoices";
import { circulars, circularPages } from "../src/sample/circulars";
import { itemMasterCsv, layoutACsv, layoutBXlsx } from "../src/sample/registers";
import { sampleSchemes } from "../src/sample/schemes";

async function main() {
  const sample = buildSample();
  await mkdir("samples/circulars", { recursive: true });
  const write = (name: string, body: string | Buffer) => writeFile(`samples/${name}`, body);

  await write("item-master.csv", itemMasterCsv());
  await write("sales-register-oct-nov.csv", layoutACsv(sample.history.filter((l) => l.date < "2026-12-01")));
  await write(
    "sales-register-dec.xlsx",
    await layoutBXlsx(sample.history.filter((l) => l.date >= "2026-12-01"), "Sales Register: 1-Dec-26 to 27-Dec-26"),
  );
  await write("daily-check-28-dec.csv", layoutACsv(sample.daily));
  await write("golden.json", `${JSON.stringify(buildGolden(sample), null, 2)}\n`);
  await write(
    "circulars/expected.json",
    `${JSON.stringify(
      {
        description:
          "What a correct reading of each circular gives: its text per page, and the typed rule with a quote for every field. Used as the recorded fixture for the AI layer.",
        circulars: circulars.map((c) => ({
          id: c.id,
          file: c.file,
          pages: circularPages(c),
          schemes: sampleSchemes.filter((s) => s.circularId === c.id).map((s) => ({
            schemeCode: s.schemeCode,
            version: s.version,
            rule: s.rule,
            covered: s.covered,
            excluded: s.excluded,
          })),
        })),
      },
      null,
      2,
    )}\n`,
  );
  console.log(`wrote ${sample.history.length} history lines and ${sample.daily.length} daily lines to samples/`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
