import type { IstDate } from "./dates";
import type { Provenanced, SchemeRule } from "./rule";

// A confirmed rule version with the circular's product wording already mapped to the
// distributor's catalogue. The engine never sees unmapped wording.
export type ConfirmedRule = {
  versionId: string;
  brandId: string;
  rule: SchemeRule;
  coveredSkuIds: readonly string[];
  excludedSkuIds: readonly string[];
  freeSkuId?: string;
};

export type InvoiceLine = {
  voucherNo: string;
  lineNo: number;
  date: IstDate;
  retailerId: string;
  skuId: string;
  brandId: string;
  quantity: number;
  freeQuantity: number;
  ratePaise: number;
  // Value before any scheme discount and before GST (quantity x rate unless the export says otherwise).
  grossPaise: number;
  gstPaise: number;
  discountGivenPaise: number;
};

export const lineKey = (l: Pick<InvoiceLine, "voucherNo" | "lineNo">) => `${l.voucherNo}#${l.lineNo}`;

export type LineStatus =
  | "qualifies"
  | "outside_window"
  | "sku_not_covered"
  | "below_slab"
  | "benefit_mismatch"
  | "not_evaluated";

export type ReasonCode =
  | "matches_rule"
  | "no_rule"
  | "no_applicable_rule"
  | "overlapping_schemes"
  | "free_sku_differs"
  | "before_start"
  | "after_end"
  | "sku_excluded"
  | "sku_not_in_scheme"
  | "below_lowest_slab"
  | "below_buy_qty"
  | "given_below_slab"
  | "wrong_slab"
  | "over_given"
  | "under_given";

// The clause that decided a result, with the circular's own words.
export type ClauseRef = { field: string; quote: string; page: number; source: Provenanced<unknown>["source"] };

export type LineResult = {
  lineKey: string;
  ruleVersionId: string | null;
  status: LineStatus;
  reason: ReasonCode;
  // Rupee value in paise. For free goods, units are valued at the line's rate.
  expectedPaise: number;
  givenPaise: number;
  // given minus expected: positive means the distributor gave more than the scheme allows.
  variancePaise: number;
  // What the brand can be asked to pay for this line: the smaller of given and expected.
  claimablePaise: number;
  clause: ClauseRef | null;
  detail?: {
    monthBasePaise?: number;
    slabBp?: number | null;
    givenBp?: number | null;
    expectedUnits?: number;
    givenUnits?: number;
  };
};

export type RetailerMonth = {
  ruleVersionId: string;
  retailerId: string;
  month: string;
  basePaise: number;
  slabBp: number | null;
  expectedPaise: number;
  givenPaise: number;
};

export type Evaluation = { results: LineResult[]; retailerMonths: RetailerMonth[] };

export type ClaimLine = {
  lineKey: string;
  ruleVersionId: string;
  month: string;
  retailerId: string;
  amountPaise: number;
  clause: ClauseRef | null;
};

export type Claim = {
  ruleVersionId: string;
  month: string;
  totalPaise: number;
  lines: ClaimLine[];
};
