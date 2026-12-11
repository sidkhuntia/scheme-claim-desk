import type { LineStatus } from "@/engine";

export const STATUS_LABEL: Record<LineStatus, string> = {
  qualifies: "Matches the scheme",
  below_slab: "Below the slab",
  benefit_mismatch: "Discount differs from the scheme",
  outside_window: "Given outside the scheme dates",
  sku_not_covered: "Item not covered",
  not_evaluated: "Not checked",
};

export const ATTENTION: readonly LineStatus[] = ["benefit_mismatch", "outside_window", "sku_not_covered"];
