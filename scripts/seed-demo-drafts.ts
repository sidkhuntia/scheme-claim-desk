// Puts three model-read sample circulars on a local distributor's Schemes page, so the rule card
// can be tried without Bedrock: `pnpm seed-drafts "Your distributor name"`. Import the item master
// on the Catalogue page first. Local stack only.
import { seedReadDraft } from "./seed-read-draft";

const tenant = process.argv[2];
if (!tenant) {
  console.error('usage: pnpm seed-drafts "<distributor name>"');
  process.exit(2);
}

const drafts: [string, string, boolean, string][] = [
  ["sun-dec-slab", "Sunrise Biscuits", false, "a clean PDF reading, ready to confirm"],
  ["kir-dw-q4", "Kiran Home Care", true, "a photo reading, every field needs your tick"],
  ["nir-display", "Nirmal Dairy", false, "a scheme type the app does not support"],
];

async function main() {
  for (const [id, brand, transcribe, what] of drafts) {
    const version = await seedReadDraft(tenant, id, brand, transcribe);
    console.log(`${id}: ${what} -> /schemes/${version}`);
  }
}

main().catch((e) => {
  console.error("seed-drafts failed:", e instanceof Error ? e.message : e, "\nIs the item master imported for this distributor?");
  process.exit(1);
});
