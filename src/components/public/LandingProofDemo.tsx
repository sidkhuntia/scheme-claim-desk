"use client";

import { useId, useState, type KeyboardEvent } from "react";
import { FileText } from "lucide-react";
import { cn } from "cn";
import { StatusPill, type StatusIcon } from "@/components/desk/StatusPill";

export type LandingScenarioId = "pre-dispatch" | "month-end";

export interface LandingScenario {
  id: LandingScenarioId;
  tabLabel: string;
  statusTone: "violation" | "ok";
  statusIcon: StatusIcon;
  statusLabel: string;
  invoice: {
    voucherNo: string;
    retailer: string;
    item: string;
    date: string;
    basisLabel: string;
    monthTotal: string;
    given: string;
    givenNote: string;
    shouldBe: string;
    shouldBeNote: string;
    deltaLabel: string;
    delta: string;
  };
  circular: {
    brand: string;
    schemeCode: string;
    reference: string;
    page: number;
    before: string;
    quote: string;
    after: string;
  };
  explanation: string;
}

const SCENARIOS: readonly [LandingScenario, LandingScenario] = [
  {
    id: "pre-dispatch",
    tabLabel: "Over-slab invoice flagged before dispatch",
    statusTone: "violation",
    statusIcon: "error",
    statusLabel: "Fix before dispatch",
    invoice: {
      voucherNo: "INV-2291",
      retailer: "Sharma Stores",
      item: "Glucose Biscuit 200 g (2 cases · ₹2,640.00 net)",
      date: "28 Dec 2026",
      basisLabel: "December eligible sales",
      monthTotal: "₹62,400.00",
      shouldBe: "₹52.80",
      shouldBeNote: "2% slab allowed",
      given: "₹79.20",
      givenNote: "3% billed on invoice",
      deltaLabel: "Unclaimable excess",
      delta: "+₹26.40",
    },
    circular: {
      brand: "Sunrise Biscuits Pvt Ltd",
      schemeCode: "SUN-DEC-SLAB",
      reference: "Trade Circular SB/TC/2026/118 (PDF)",
      page: 1,
      before:
        "We are pleased to announce a monthly slab discount for retailers on Glucose Biscuit and Marie Gold, all pack sizes excluding 50 g packs.\nScheme period: 1 December 2026 to 31 December 2026, both days included.\nRetailer net purchase in the month Discount\n",
      quote: "Rs 50,000 and above 2% on net value\nRs 1,00,000 and above 3% on net value",
      after: "",
    },
    explanation:
      "Sharma Stores stands at ₹62,400.00 for December, so only the 2% slab (₹52.80) applies. Billing 3% (₹79.20) leaves ₹26.40 the brand will not reimburse unless fixed before dispatch.",
  },
  {
    id: "month-end",
    tabLabel: "Month-end claim proof ready for brand",
    statusTone: "ok",
    statusIcon: "check",
    statusLabel: "Claimable",
    invoice: {
      voucherNo: "INV-2288",
      retailer: "Joshi Provision",
      item: "Dish Wash Liquid 1 L (6 cases · ₹27,900.00 net)",
      date: "28 Dec 2026",
      basisLabel: "Invoice net value",
      monthTotal: "₹27,900.00",
      shouldBe: "₹1,116.00",
      shouldBeNote: "4% flat allowed",
      given: "₹1,116.00",
      givenNote: "4% passed on invoice",
      deltaLabel: "Claimable amount",
      delta: "₹1,116.00",
    },
    circular: {
      brand: "Kiran Home Care Ltd",
      schemeCode: "KIR-DW-Q4",
      reference: "Scheme Circular KHC/DW/Q4/07 (photo)",
      page: 1,
      before:
        "Scheme Code KIR-DW-Q4\nKiran Dish Wash Liquid and Kiran Dish Wash Bar, all packs, get ",
      quote: "4% discount on invoice value",
      after:
        ".\nValid from 1 October 2026 till 31 December 2026.\nDistributors must pass the discount to retailers on the invoice.\nClaims to be filed within 30 days of the scheme end with retailer-wise details.",
    },
    explanation:
      "Joshi Provision's ₹27,900.00 invoice falls inside the Q4 window and matches the 4% rule to the paisa. ₹1,116.00 is added to the retailer-wise claim sheet with this clause attached.",
  },
];

export function LandingProofDemo() {
  const [activeId, setActiveId] = useState<LandingScenarioId>("pre-dispatch");
  const baseId = useId();

  const activeIndex = activeId === "pre-dispatch" ? 0 : 1;
  const scenario = SCENARIOS[activeIndex];

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight" && event.key !== "Home" && event.key !== "End") {
      return;
    }
    event.preventDefault();
    const nextIndex =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? SCENARIOS.length - 1
          : (index + (event.key === "ArrowRight" ? 1 : -1) + SCENARIOS.length) % SCENARIOS.length;
    const nextScenario = SCENARIOS[nextIndex];
    if (!nextScenario) return;
    setActiveId(nextScenario.id);
    const nextTab = document.getElementById(`${baseId}-tab-${nextScenario.id}`);
    nextTab?.focus();
  }

  return (
    <div className="overflow-hidden rounded-sheet border border-line bg-sheet shadow-[var(--shadow-sheet)]">
      <div className="flex flex-col gap-3 border-b border-line bg-surface-subtle/70 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="tablist"
          aria-label="Sample invoice check scenarios"
          className="grid grid-cols-1 gap-1.5 sm:inline-flex sm:flex-wrap"
        >
          {SCENARIOS.map((item, index) => {
            const isSelected = item.id === activeId;
            return (
              <button
                key={item.id}
                id={`${baseId}-tab-${item.id}`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-controls={`${baseId}-panel`}
                tabIndex={isSelected ? 0 : -1}
                onClick={() => setActiveId(item.id)}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
                className={cn(
                  "inline-flex min-h-11 cursor-pointer items-center justify-start rounded-control border px-3.5 py-2 text-left font-sans text-sm font-medium transition-[color,background-color,border-color] duration-[160ms] ease-[var(--ease-out)] sm:justify-center",
                  isSelected
                    ? "border-line bg-sheet font-semibold text-ink shadow-xs"
                    : "border-transparent bg-transparent text-ink-muted hover:bg-sheet/60 hover:text-ink",
                )}
              >
                {item.tabLabel}
              </button>
            );
          })}
        </div>

        <p className="font-sans text-sm text-ink-muted">Illustrative sample from the demo workspace</p>
      </div>

      <div
        id={`${baseId}-panel`}
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-${scenario.id}`}
        tabIndex={0}
        className="grid grid-cols-1 divide-y divide-line lg:grid-cols-12 lg:divide-x lg:divide-y-0"
      >
        <div className="min-w-0 p-5 sm:p-6 lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-sans text-base font-semibold text-ink">{scenario.invoice.retailer}</p>
              <p className="mt-0.5 font-sans text-sm text-ink-muted tabular-nums">
                {scenario.invoice.voucherNo} · {scenario.invoice.date}
              </p>
            </div>
            <StatusPill
              tone={scenario.statusTone}
              icon={scenario.statusIcon}
              label={scenario.statusLabel}
            />
          </div>

          <dl className="mt-5 grid grid-cols-1 gap-x-6 gap-y-3 border-t border-line pt-4 sm:grid-cols-2">
            <div className="min-w-0">
              <dt className="font-sans text-sm text-ink-muted">Stock item</dt>
              <dd className="mt-0.5 font-sans text-sm font-medium text-ink">{scenario.invoice.item}</dd>
            </div>
            <div className="min-w-0">
              <dt className="font-sans text-sm text-ink-muted">{scenario.invoice.basisLabel}</dt>
              <dd className="mt-0.5 font-sans text-sm font-semibold text-ink tabular-nums">
                {scenario.invoice.monthTotal}
              </dd>
            </div>
          </dl>

          <dl className="mt-5 grid grid-cols-1 gap-4 border-t border-line pt-4 sm:grid-cols-3">
            <div className="min-w-0">
              <dt className="font-sans text-sm text-ink-muted">Should be</dt>
              <dd className="mt-1">
                <span className="block font-sans text-base font-bold text-ink tabular-nums">
                  {scenario.invoice.shouldBe}
                </span>
                <span className="mt-0.5 block font-sans text-sm text-ink-muted">{scenario.invoice.shouldBeNote}</span>
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="font-sans text-sm text-ink-muted">Given on invoice</dt>
              <dd className="mt-1">
                <span className="block font-sans text-base font-bold text-ink tabular-nums">
                  {scenario.invoice.given}
                </span>
                <span className="mt-0.5 block font-sans text-sm text-ink-muted">{scenario.invoice.givenNote}</span>
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="font-sans text-sm text-ink-muted">{scenario.invoice.deltaLabel}</dt>
              <dd className="mt-1">
                <span
                  className={cn(
                    "block font-sans text-base font-bold tabular-nums",
                    scenario.statusTone === "violation" ? "text-violation" : "text-ok",
                  )}
                >
                  {scenario.invoice.delta}
                </span>
                <span className="mt-0.5 block font-sans text-sm text-ink-muted">
                  {scenario.statusTone === "violation" ? "Not reimbursed by brand" : "Matches circular rule"}
                </span>
              </dd>
            </div>
          </dl>

          <p className="mt-5 border-t border-line pt-4 font-sans text-sm leading-relaxed text-ink">
            {scenario.explanation}
          </p>
        </div>

        <div className="flex min-w-0 flex-col justify-between bg-surface-subtle/35 p-5 sm:p-6 lg:col-span-5">
          <div className="min-w-0">
            <div className="flex items-start gap-2.5">
              <FileText aria-hidden className="mt-0.5 size-4 shrink-0 text-stamp" />
              <div className="min-w-0">
                <p className="font-sans text-base font-semibold text-ink">{scenario.circular.brand}</p>
                <p className="mt-0.5 font-sans text-sm text-ink-muted tabular-nums">
                  {scenario.circular.schemeCode} · {scenario.circular.reference} · Page {scenario.circular.page}
                </p>
              </div>
            </div>

            <blockquote className="mt-4 border-l-2 border-stamp pl-4 font-serif text-base leading-relaxed whitespace-pre-line text-ink">
              {scenario.circular.before}
              <mark key={scenario.id} className="quote-verified quote-sweep bg-transparent text-ink">
                {scenario.circular.quote}
              </mark>
              {scenario.circular.after}
            </blockquote>
          </div>

          <p className="mt-5 border-t border-line pt-3 font-sans text-sm text-ink-muted">
            Sample circular bundled with the demo. Brand names, retailers, and figures are illustrative.
          </p>
        </div>
      </div>
    </div>
  );
}
