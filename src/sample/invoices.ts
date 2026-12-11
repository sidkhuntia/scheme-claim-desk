import {
  buildClaims,
  evaluate,
  lineKey,
  percentOf,
  type ClaimLine,
  type InvoiceLine,
  type LineStatus,
  type ReasonCode,
} from "@/engine";
import { brands, retailers, skuById, skusOf, type Sku } from "./catalogue";
import { prng, type Prng } from "./prng";
import { confirmedSampleRules } from "./schemes";

export const HISTORY_START = "2026-10-01";
export const HISTORY_END = "2026-12-27";
export const SAMPLE_TODAY = "2026-12-28";
const LAST_HISTORY_VOUCHER = 2287;

export type PlantedKind =
  | "after_end"
  | "outdated_scheme_rate"
  | "excluded_pack"
  | "sku_not_in_scheme"
  | "wrong_slab"
  | "given_below_slab"
  | "free_over"
  | "free_under";

export type Planted = {
  lineKey: string;
  kind: PlantedKind;
  status: LineStatus;
  reason: ReasonCode;
  expectedPaise: number;
  givenPaise: number;
};

export type SeededClaim = {
  ruleVersionId: string;
  period: string;
  status: "settled" | "part_settled";
  totalPaise: number;
  settledPaise: number;
  lines: ClaimLine[];
  shortPaid: { lineKey: string; amountPaise: number }[];
};

export type Sample = {
  history: InvoiceLine[];
  daily: InvoiceLine[];
  planted: Planted[];
  // qualifying lines that the seeded claims left out
  neverClaimed: string[];
  claims: SeededClaim[];
};

type Draft = InvoiceLine & { extra?: boolean };

const MONTHS = [
  { month: "2026-10", from: "2026-10-01", to: "2026-10-31" },
  { month: "2026-11", from: "2026-11-01", to: "2026-11-30" },
  { month: "2026-12", from: "2026-12-01", to: HISTORY_END },
];

// average rupees a retailer of size 1 buys from each brand in a month
const BRAND_SPEND = { sun: 70_000, kir: 70_000, nir: 36_000 } as Record<string, number>;

function skuWeight(s: Sku) {
  if (s.brandId === "sun") return s.family === "Glucose Biscuit" || s.family === "Marie Gold" ? 3 : 1;
  if (s.brandId === "kir") return s.family.startsWith("Power Wash") ? 2 : s.family.startsWith("Dish Wash") ? 1.5 : 1;
  return s.id === "NIR-PURGHE-500ML" ? 4 : 1;
}

const day = (month: string, d: number) => `${month}-${String(d).padStart(2, "0")}`;
const lastDay = (to: string) => Number(to.slice(8));

function newLine(date: string, retailerId: string, sku: Sku, quantity: number): Draft {
  return {
    voucherNo: "",
    lineNo: 0,
    date,
    retailerId,
    skuId: sku.id,
    brandId: sku.brandId,
    quantity,
    freeQuantity: 0,
    ratePaise: sku.casePaise,
    grossPaise: quantity * sku.casePaise,
    gstPaise: 0,
    discountGivenPaise: 0,
  };
}

type Invoice = { date: string; retailerId: string; lines: Draft[] };

function baseInvoices(rnd: Prng): Invoice[] {
  const out: Invoice[] = [];
  for (const r of retailers) {
    for (const m of MONTHS) {
      for (const b of brands) {
        const spend = BRAND_SPEND[b.id] * r.size * Math.min(1.8, Math.max(0.55, Math.exp(0.22 * rnd.normal()))) * 100;
        const invoices = rnd.int(2, 4);
        for (let i = 0; i < invoices; i++) {
          const count = rnd.int(2, 4);
          const share = spend / (invoices * count);
          const lines: Draft[] = [];
          const used = new Set<string>();
          for (let j = 0; j < count; j++) {
            const sku = rnd.weighted(skusOf(b.id).filter((s) => !used.has(s.id)), skuWeight);
            used.add(sku.id);
            const quantity = Math.max(1, Math.round((share * (0.5 + rnd.next())) / sku.casePaise));
            lines.push(newLine("", r.id, sku, quantity));
          }
          out.push({ date: day(m.month, rnd.int(1, lastDay(m.to))), retailerId: r.id, lines });
        }
      }
    }
  }
  return out;
}

function withGst(l: Draft): Draft {
  const sku = skuById.get(l.skuId)!;
  return { ...l, gstPaise: percentOf(l.grossPaise - l.discountGivenPaise, sku.gstPct * 100) };
}

function number(invoices: Invoice[], first: number): Draft[] {
  const sorted = invoices.toSorted((a, b) => a.date.localeCompare(b.date) || a.retailerId.localeCompare(b.retailerId));
  return sorted.flatMap((inv, i) =>
    inv.lines.map((l, j) => ({ ...l, date: inv.date, voucherNo: `INV-${first + i}`, lineNo: j + 1 })),
  );
}

const baselineResults = (lines: Draft[]) => {
  const { results } = evaluate(lines, confirmedSampleRules());
  return new Map(results.map((r) => [r.lineKey, r]));
};

export function buildSample(seed = 20261211): Sample {
  const rnd = prng(seed);
  const invoices = baseInvoices(rnd);

  // Sharma Stores buys Sunrise slab products in December: scale them so the daily check can show a
  // retailer sitting in the 2% slab at about Rs 62,400.
  const slabSkus = new Set(skusOf("sun").filter((s) => (s.family === "Glucose Biscuit" || s.family === "Marie Gold") && s.packSize !== 50).map((s) => s.id));
  const sharmaDec = invoices
    .filter((i) => i.retailerId === "ret-01" && i.date.startsWith("2026-12"))
    .flatMap((i) => i.lines.filter((l) => slabSkus.has(l.skuId)));
  const todayGross = 2 * skuById.get("SUN-GLUBIS-200G")!.casePaise;
  const sharmaTotal = sharmaDec.reduce((s, l) => s + l.grossPaise, 0);
  const factor = (6_240_000 - todayGross) / sharmaTotal;
  for (const l of sharmaDec) {
    l.quantity = Math.max(1, Math.round(l.quantity * factor));
    l.grossPaise = l.quantity * l.ratePaise;
  }

  // Six invoices dated after the revised cream-sandwich scheme ended, still carrying its discount.
  const afterEnd: Invoice[] = retailers
    .filter((_, i) => i % 7 === 3)
    .slice(0, 6)
    .map((r, i) => ({
      date: i < 3 ? "2026-12-01" : "2026-12-02",
      retailerId: r.id,
      lines: [{ ...newLine("", r.id, skuById.get("SUN-CRESAN-120G")!, rnd.int(3, 9)), extra: true }],
    }));

  const first = LAST_HISTORY_VOUCHER - (invoices.length + afterEnd.length) + 1;
  let lines = number([...invoices, ...afterEnd], first);

  // Baseline: every line carries exactly what the rules allow.
  const baseline = baselineResults(lines);
  lines = lines.map((l) => {
    const r = baseline.get(lineKey(l))!;
    if (r.ruleVersionId === null || r.status === "not_evaluated") return l;
    return r.detail?.expectedUnits !== undefined
      ? { ...l, freeQuantity: r.detail.expectedUnits }
      : { ...l, discountGivenPaise: r.expectedPaise };
  });

  const planted: Planted[] = [];
  const byKey = new Map(lines.map((l, i) => [lineKey(l), i]));
  const plant = (
    l: Draft,
    patch: Partial<Draft>,
    kind: PlantedKind,
    status: LineStatus,
    reason: ReasonCode,
    expectedPaise: number,
    givenOf: (next: Draft) => number,
  ) => {
    if (planted.some((p) => p.lineKey === lineKey(l))) throw new Error(`sample data: ${lineKey(l)} planted twice`);
    const next = { ...l, ...patch };
    lines[byKey.get(lineKey(l))!] = next;
    planted.push({ lineKey: lineKey(l), kind, status, reason, expectedPaise, givenPaise: givenOf(next) });
  };
  const take = <T,>(xs: T[], n: number, what: string): T[] => {
    if (xs.length < n) throw new Error(`sample data: need ${n} ${what}, found ${xs.length}`);
    const pool = [...xs];
    return Array.from({ length: n }, () => pool.splice(rnd.int(0, pool.length - 1), 1)[0]);
  };
  const monthOfLine = (l: Draft) => l.date.slice(0, 7);

  // 1. discount still given after the scheme ended
  for (const l of lines.filter((l) => (l as Draft).extra)) {
    const given = percentOf(l.grossPaise, 400);
    plant(l, { discountGivenPaise: given }, "after_end", "outside_window", "after_end", 0, (n) => n.discountGivenPaise);
  }

  // 2. the withdrawn 3% rate still given after the 4% revision took over
  const cream = lines.filter((l) => skuById.get(l.skuId)!.family === "Cream Sandwich" && l.date >= "2026-11-10" && l.date <= "2026-11-25");
  for (const l of take(cream, 6, "cream sandwich lines in mid November")) {
    plant(l, { discountGivenPaise: percentOf(l.grossPaise, 300) }, "outdated_scheme_rate", "benefit_mismatch", "under_given", percentOf(l.grossPaise, 400), (n) => n.discountGivenPaise);
  }

  // 3. discount on the excluded 50 g packs
  const fifty = lines.filter((l) => l.date.startsWith("2026-12") && ["SUN-GLUBIS-50G", "SUN-MARGOL-50G"].includes(l.skuId));
  for (const l of take(fifty, 8, "50 g pack lines in December")) {
    plant(l, { discountGivenPaise: percentOf(l.grossPaise, 200) }, "excluded_pack", "sku_not_covered", "sku_excluded", 0, (n) => n.discountGivenPaise);
  }

  // 4. discount on a Kiran product no scheme covers
  const floor = lines.filter((l) => skuById.get(l.skuId)!.family === "Floor Cleaner");
  for (const l of take(floor, 5, "floor cleaner lines")) {
    plant(l, { discountGivenPaise: percentOf(l.grossPaise, 400) }, "sku_not_in_scheme", "sku_not_covered", "sku_not_in_scheme", 0, (n) => n.discountGivenPaise);
  }

  // 5. wrong slab and a slab given below the minimum: by retailer-month, all covered lines
  const month = evaluate(lines, confirmedSampleRules()).retailerMonths;
  const slabLines = (retailerId: string, m: string, covered: (id: string) => boolean) =>
    lines.filter((l) => l.retailerId === retailerId && monthOfLine(l) === m && covered(l.skuId));
  const sunCovered = (id: string) => slabSkus.has(id);
  const kirCovered = (id: string) => skuById.get(id)!.family.startsWith("Power Wash");
  const pickMonths = (versionId: string, m: string, test: (bp: number | null) => boolean, n: number, exclude: Set<string>) =>
    take(
      month.filter((x) => x.ruleVersionId === versionId && x.month === m && test(x.slabBp) && !exclude.has(x.retailerId)),
      n,
      `${versionId} retailers in ${m}`,
    );
  const touched = new Set<string>(["ret-01", "ret-06"]);

  const decSlab = "v-SUN-DEC-SLAB-1";
  for (const rm of pickMonths(decSlab, "2026-12", (bp) => bp === 200, 3, touched)) {
    touched.add(rm.retailerId);
    for (const l of slabLines(rm.retailerId, rm.month, sunCovered)) {
      plant(l, { discountGivenPaise: percentOf(l.grossPaise, 300) }, "wrong_slab", "benefit_mismatch", "wrong_slab", percentOf(l.grossPaise, 200), (n) => n.discountGivenPaise);
    }
  }
  for (const rm of pickMonths(decSlab, "2026-12", (bp) => bp === null, 3, touched)) {
    touched.add(rm.retailerId);
    for (const l of slabLines(rm.retailerId, rm.month, sunCovered)) {
      plant(l, { discountGivenPaise: percentOf(l.grossPaise, 200) }, "given_below_slab", "benefit_mismatch", "given_below_slab", 0, (n) => n.discountGivenPaise);
    }
  }
  const kirSlab = "v-KIR-DET-SLAB-1";
  for (const rm of pickMonths(kirSlab, "2026-11", (bp) => bp === 250, 2, touched)) {
    touched.add(rm.retailerId);
    for (const l of slabLines(rm.retailerId, rm.month, kirCovered)) {
      plant(l, { discountGivenPaise: percentOf(l.grossPaise, 400) }, "wrong_slab", "benefit_mismatch", "wrong_slab", percentOf(l.grossPaise, 250), (n) => n.discountGivenPaise);
    }
  }

  // 6. free goods over and under the rule
  const ghee = lines.filter((l) => l.skuId === "NIR-PURGHE-500ML" && l.quantity >= 10);
  const chosen = take(ghee, 10, "ghee lines of 10 cases or more");
  for (const l of chosen.slice(0, 5)) {
    plant(l, { freeQuantity: l.freeQuantity + 1 }, "free_over", "benefit_mismatch", "over_given", Math.floor(l.quantity / 10) * l.ratePaise, (n) => n.freeQuantity * n.ratePaise);
  }
  for (const l of chosen.slice(5)) {
    plant(l, { freeQuantity: 0 }, "free_under", "benefit_mismatch", "under_given", Math.floor(l.quantity / 10) * l.ratePaise, (n) => n.freeQuantity * n.ratePaise);
  }

  lines = lines.map(withGst);
  const history: InvoiceLine[] = lines.map((l) => {
    const line = { ...l };
    delete line.extra;
    return line;
  });

  const daily = dailyInvoices(history);
  return { history, daily, planted: planted.map((p) => ({ ...p })), ...seedClaims(history, rnd) };
}

function dailyInvoices(history: InvoiceLine[]): InvoiceLine[] {
  const rules = confirmedSampleRules();
  const make = (n: number, retailerId: string, skuId: string, quantity: number, over: Partial<InvoiceLine> = {}): InvoiceLine =>
    withGst({
      ...newLine(SAMPLE_TODAY, retailerId, skuById.get(skuId)!, quantity),
      voucherNo: `INV-${n}`,
      lineNo: 1,
      ...over,
    });
  const gross = (skuId: string, q: number) => q * skuById.get(skuId)!.casePaise;

  // the retailer with the biggest December Sunrise slab purchases gets the right slab
  const decTotals = new Map<string, number>();
  for (const l of history) {
    if (l.date.startsWith("2026-12") && ["SUN-GLUBIS-100G", "SUN-GLUBIS-200G", "SUN-GLUBIS-500G", "SUN-MARGOL-100G", "SUN-MARGOL-250G", "SUN-MARGOL-500G"].includes(l.skuId)) {
      decTotals.set(l.retailerId, (decTotals.get(l.retailerId) ?? 0) + l.grossPaise);
    }
  }
  const biggest = [...decTotals].filter(([id]) => id !== "ret-01").sort((a, b) => b[1] - a[1])[0][0];
  const bigLine = make(2289, biggest, "SUN-MARGOL-100G", 4);
  const total = decTotals.get(biggest)! + bigLine.grossPaise;
  const slabs = (rules.find((r) => r.versionId === "v-SUN-DEC-SLAB-1")!.rule as { slabs: { value: { minPaise: number; percentBp: number }[] } }).slabs.value;
  const bp = slabs.findLast((s) => total >= s.minPaise)?.percentBp ?? 0;
  bigLine.discountGivenPaise = percentOf(bigLine.grossPaise, bp);

  return [
    make(2288, "ret-11", "KIR-DISWASLIQ-1L", 6, { discountGivenPaise: percentOf(gross("KIR-DISWASLIQ-1L", 6), 400) }),
    withGst(bigLine),
    make(2290, "ret-02", "KIR-DISWASBAR-130G", 4),
    make(2291, "ret-01", "SUN-GLUBIS-200G", 2, { discountGivenPaise: percentOf(gross("SUN-GLUBIS-200G", 2), 300) }),
    make(2292, "ret-06", "NIR-PURGHE-500ML", 12, { freeQuantity: 1 }),
    make(2293, "ret-14", "SUN-GLUBIS-50G", 5, { discountGivenPaise: percentOf(gross("SUN-GLUBIS-50G", 5), 200) }),
  ];
}

function seedClaims(history: InvoiceLine[], rnd: Prng): Pick<Sample, "claims" | "neverClaimed"> {
  const { results } = evaluate(history, confirmedSampleRules());
  const claimable = buildClaims(results, history).filter((c) => c.month < "2026-12");
  const everyLine = claimable.flatMap((c) => c.lines);
  const neverClaimed = new Set<string>();
  const pool = [...everyLine];
  while (neverClaimed.size < 14) neverClaimed.add(pool.splice(rnd.int(0, pool.length - 1), 1)[0].lineKey);

  const claims = claimable.flatMap((c): SeededClaim[] => {
    const lines = c.lines.filter((l) => !neverClaimed.has(l.lineKey));
    if (lines.length === 0) return [];
    const totalPaise = lines.reduce((s, l) => s + l.amountPaise, 0);
    const november = c.month === "2026-11";
    const shortPaid = november ? lines.slice(0, Math.min(3, lines.length)).map((l) => ({ lineKey: l.lineKey, amountPaise: l.amountPaise })) : [];
    const short = shortPaid.reduce((s, l) => s + l.amountPaise, 0);
    return [
      {
        ruleVersionId: c.ruleVersionId,
        period: c.month,
        status: november && short > 0 ? "part_settled" : "settled",
        totalPaise,
        settledPaise: totalPaise - short,
        lines,
        shortPaid,
      },
    ];
  });
  return { claims, neverClaimed: [...neverClaimed].sort() };
}
