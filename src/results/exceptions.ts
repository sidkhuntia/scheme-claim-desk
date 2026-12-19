import { toCsv } from "@/lib/csv";
import type { DailyRow } from "./daily";

const HEADER = ["Voucher", "Retailer", "Item", "Quantity", "Status", "Scheme", "Given (Rs)", "Allowed (Rs)", "Difference (Rs)", "What to correct"] as const;

const rupees = (paise: number) => `${paise < 0 ? "-" : ""}${Math.floor(Math.abs(paise) / 100)}.${String(Math.abs(paise) % 100).padStart(2, "0")}`;

export const CORRECTION =
  "Correct the discount in your billing system, then check the invoice again. Scheme Claim Desk does not change your billing system.";

// The exception report: only the lines of the current preview that need attention, one row each.
// Built from the preview rows themselves, so it can never list a line that was not just checked.
export function exceptionsCsv(rows: readonly DailyRow[]): string {
  const lines = rows
    .filter((r) => r.attention)
    .map((r) => [
      r.voucherNo,
      r.retailer,
      r.item,
      r.quantity,
      r.status,
      r.schemeCode ?? "",
      // Amounts are numbers the program wrote, so a leading minus is a sign and stays.
      rupees(r.givenPaise),
      rupees(r.expectedPaise),
      rupees(r.variancePaise),
      `${r.text} ${CORRECTION}`,
    ]);
  return toCsv([HEADER, ...lines]);
}
