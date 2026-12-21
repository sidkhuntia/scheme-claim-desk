"use client";

import { useActionState, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, CircleX, FileDown, ShieldCheck } from "lucide-react";
import { DropzoneInput } from "@/components/desk/DropzoneInput";
import { Money } from "@/components/desk/Money";
import { StatusPill } from "@/components/desk/StatusPill";
import { EvidenceDrawer } from "@/components/evidence/EvidenceDrawer";
import { rememberOpener } from "@/components/evidence/opener";
import { hintClass, labelClass, textareaClass } from "@/components/field-styles";
import { ColumnFields, FileProblems } from "@/components/register/FileSummary";
import { submitTo } from "@/components/register/submit";
import { Button } from "@/components/ui/button";
import { formatCount } from "@/lib/format";
import { CORRECTION, exceptionsCsv } from "@/results/exceptions";
import type { DailyRow } from "@/results/daily";
import { dailyAction, type DailyState } from "./actions";

const SAMPLE_URL = "/samples/daily-check-28-dec.csv";

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export function DailyForm({ isDemo }: { isDemo: boolean }) {
  const [state, run, pending] = useActionState<DailyState, FormData>(dailyAction, null);
  const formRef = useRef<HTMLFormElement>(null);
  const checkRef = useRef<HTMLButtonElement>(null);
  const pasteRef = useRef<HTMLTextAreaElement>(null);
  const [selected, setSelected] = useState<DailyRow | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  // The inputs were edited after the last check, so the preview no longer describes them.
  const [editedAfter, setEditedAfter] = useState<DailyState>(null);
  const { summary, check } = state ?? {};
  const dirty = editedAfter === state && state !== null;
  const saved = state?.saved;

  async function loadSample() {
    setLoadError(null);
    try {
      const res = await fetch(SAMPLE_URL, { cache: "no-store" });
      if (!res.ok) throw new Error("missing");
      const sample = await res.text();
      formRef.current?.reset();
      if (pasteRef.current) pasteRef.current.value = sample;
      // Posted exactly like a pasted file: through the same parser and the same engine.
      formRef.current?.requestSubmit(checkRef.current);
    } catch {
      setLoadError("The sample invoices could not be loaded. Paste or upload a file instead.");
    }
  }

  return (
    <form
      ref={formRef}
      onSubmit={(e) => {
        setConfirming(false);
        submitTo(run)(e);
      }}
      onChange={() => { setEditedAfter(state); setConfirming(false); }}
      className="space-y-6"
    >
      <section className="panel overflow-hidden">
        <div className="grid gap-6 p-4 sm:p-5 lg:grid-cols-2">
          <DropzoneInput id="file" name="file" label="Today's invoices (CSV or Excel)" accept=".csv,.xlsx,text/csv" hint="One row per invoice line, as exported from your billing software." disabled={pending} />
          <div className="flex flex-col space-y-1.5">
            <label htmlFor="paste" className={`${labelClass} block`}>
              Or paste rows from a spreadsheet, header included
            </label>
            <textarea ref={pasteRef} id="paste" name="paste" rows={5} disabled={pending} placeholder="Voucher No, Date, Retailer, Item, Qty, Rate, Discount..." className={`${textareaClass} flex-1`} />
            <p className={hintClass}>Tab- or comma-separated.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 border-t border-line bg-surface-subtle px-4 py-3 sm:px-5">
          <Button ref={checkRef} type="submit" name="intent" value="check" size="lg" disabled={pending}>
            {pending ? "Checking invoices" : "Check invoices"}
          </Button>
          {isDemo && (
            <Button type="button" variant="outline" size="lg" onClick={loadSample} disabled={pending}>
              Load six sample invoices
            </Button>
          )}
          <p className="text-xs text-ink-faint">Checking never saves anything.</p>
        </div>
      </section>

      {loadError && (
        <p role="alert" className="flex items-start gap-2 rounded-control border border-violation/25 bg-violation-tint px-3 py-2.5 text-sm text-violation">
          <CircleX aria-hidden className="mt-0.5 size-4 shrink-0" />
          {loadError}
        </p>
      )}
      {state?.error && (
        <p role="alert" className="flex items-start gap-2 rounded-control border border-violation/25 bg-violation-tint px-3 py-2.5 text-sm text-violation">
          <CircleX aria-hidden className="mt-0.5 size-4 shrink-0" />
          {state.error}
        </p>
      )}
      {saved && (
        <p role="status" className="flex items-start gap-2 rounded-control border border-ok/25 bg-ok-tint px-3 py-2.5 text-sm text-ok">
          <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span className="tabular">
            Saved {formatCount(saved.newLines)} lines in {formatCount(saved.newVouchers)} invoices to your sales register.
            {saved.existingVouchers > 0 && ` ${formatCount(saved.existingVouchers)} already there ${saved.existingVouchers === 1 ? "was" : "were"} left as stored.`} They now count toward each retailer&apos;s month.
          </span>
        </p>
      )}

      {check && (
        <section aria-labelledby="result-title" className="panel overflow-hidden">
          <div className="flex flex-col gap-4 border-b border-line p-4 sm:p-5 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 space-y-1">
              <h2 id="result-title" className="section-title">
                {check.toFix === 0 ? "Nothing to fix" : `${check.matches} ${check.matches === 1 ? "line matches" : "lines match"} · ${check.toFix} ${check.toFix === 1 ? "needs" : "need"} attention`}
              </h2>
              <p className="text-sm text-ink-secondary">
                {formatCount(check.rows.length)} {check.rows.length === 1 ? "line" : "lines"} checked
                {dirty ? ". You changed the inputs since this check; check again to refresh it." : "."}
              </p>
              {check.excessPaise > 0 && (
                <p className="text-sm text-ink">
                  <Money paise={check.excessPaise} tone="violation" className="font-semibold" /> would be given beyond what the schemes allow. Brands will not pay it.
                </p>
              )}
              {check.shortfallPaise > 0 && (
                <p className="text-sm text-ink">
                  <Money paise={check.shortfallPaise} tone="check" className="font-semibold" /> is owed to retailers: the schemes require more than the invoice gives.
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2 lg:shrink-0 lg:flex-nowrap">
              {check.toFix > 0 && (
                <Button type="button" variant="outline" size="lg" className="md:h-[38px]" onClick={() => download("exceptions.csv", exceptionsCsv(check.rows))}>
                  <FileDown aria-hidden className="size-4" />
                  Download exception report
                </Button>
              )}
              {!saved && !dirty && (
                <Button type="button" size="lg" className="md:h-[38px]" disabled={pending || check.newVouchers === 0} onClick={() => setConfirming(true)}>
                  Save checked invoices
                </Button>
              )}
            </div>
          </div>

          {check.toFix > 0 && (
            <p className="flex items-start gap-2 border-b border-line bg-check-tint px-4 py-2.5 text-sm text-check sm:px-5">
              <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
              <span>{CORRECTION}</span>
            </p>
          )}
          {check.toFix === 0 && (
            <p className="flex items-center gap-2 border-b border-line bg-ok-tint px-4 py-2.5 text-sm text-ok sm:px-5">
              <ShieldCheck aria-hidden className="size-4 shrink-0" />
              Every discount matches a confirmed scheme. These invoices are ready to dispatch.
            </p>
          )}

          {confirming && !saved && !dirty && (
            <div role="alertdialog" aria-labelledby="confirm-title" aria-describedby="confirm-text" className="space-y-3 border-b border-line bg-stamp-tint px-4 py-4 sm:px-5">
              <h3 id="confirm-title" className="font-semibold text-ink">
                Save {formatCount(check.newVouchers)} {check.newVouchers === 1 ? "invoice" : "invoices"} to your sales register?
              </h3>
              <p id="confirm-text" className="text-sm text-ink-secondary">
                {check.storedVouchers > 0 ? `${formatCount(check.storedVouchers)} already in your register will be left as stored. ` : ""}
                Saving adds these invoices to the register and to each retailer&apos;s month. It does not change your billing system, and it does not file a claim. You can check again afterwards.
              </p>
              <div className="flex flex-wrap gap-2">
                <input type="hidden" name="confirm" value="yes" />
                <Button type="submit" name="intent" value="save" size="lg" disabled={pending}>
                  {pending ? "Saving" : "Confirm and save"}
                </Button>
                <Button type="button" variant="outline" size="lg" onClick={() => setConfirming(false)} disabled={pending}>
                  Cancel
                </Button>
              </div>
            </div>
          )}

          <div className="hidden overflow-x-auto md:block">
            <table className="ledger">
              <thead>
                <tr>
                  <th scope="col">Invoice</th>
                  <th scope="col">Retailer</th>
                  <th scope="col">Scheme</th>
                  <th scope="col" className="num">Given</th>
                  <th scope="col" className="num">Allowed</th>
                  <th scope="col" className="num">Variance</th>
                  <th scope="col">Status</th>
                  <th scope="col"><span className="sr-only">Evidence</span></th>
                </tr>
              </thead>
              <tbody>
                {check.rows.map((r) => (
                  <tr key={`${r.voucherNo}-${r.lineNo}`}>
                    <td>
                      <span className="block font-semibold whitespace-nowrap text-ink">{r.voucherNo}</span>
                      {r.alreadyStored && <span className="block text-xs text-ink-faint">Already in register</span>}
                    </td>
                    <td className="max-w-[13rem]">
                      <span className="block truncate" title={r.retailer}>{r.retailer}</span>
                      <span className="block truncate text-xs text-ink-faint">{r.item}</span>
                    </td>
                    <td className="whitespace-nowrap text-ink-secondary">{r.schemeCode ?? "—"}</td>
                    <td className="num"><Money paise={r.givenPaise} fixed /></td>
                    <td className="num"><Money paise={r.expectedPaise} fixed /></td>
                    <td className="num font-medium"><Money paise={r.variancePaise} fixed signed /></td>
                    <td className="max-w-[13rem]">
                      <StatusPill tone={r.evidence.tone === "neutral" ? "neutral" : r.evidence.tone} icon={r.attention ? "alert" : "check"} label={r.status} className="whitespace-normal py-1 text-left leading-snug" />
                    </td>
                    <td className="text-right">
                      <button type="button" onClick={(e) => {
                          rememberOpener(e.currentTarget);
                          setSelected(r);
                        }} aria-label={`Open evidence for ${r.voucherNo}`} className="inline-flex min-h-9 cursor-pointer items-center text-sm font-semibold text-stamp hover:underline">
                        Evidence
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="divide-y divide-line md:hidden">
            {check.rows.map((r) => (
              <li key={`${r.voucherNo}-${r.lineNo}`} className="space-y-2.5 px-4 py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-ink">{r.voucherNo}</p>
                    <p className="truncate text-sm text-ink-secondary">{r.retailer}</p>
                    <p className="truncate text-xs text-ink-faint">{r.item}</p>
                  </div>
                  <StatusPill tone={r.evidence.tone === "neutral" ? "neutral" : r.evidence.tone} icon={r.attention ? "alert" : "check"} label={r.status} className="shrink-0" />
                </div>
                <dl className="grid grid-cols-3 gap-2 text-sm">
                  <div>
                    <dt className="text-xs text-ink-faint">Given</dt>
                    <dd><Money paise={r.givenPaise} /></dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-faint">Allowed</dt>
                    <dd><Money paise={r.expectedPaise} /></dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-faint">Variance</dt>
                    <dd className="font-medium"><Money paise={r.variancePaise} signed /></dd>
                  </div>
                </dl>
                <button type="button" onClick={(e) => {
                          rememberOpener(e.currentTarget);
                          setSelected(r);
                        }} aria-label={`Open evidence for ${r.voucherNo}`} className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 text-sm font-semibold text-stamp">
                  View evidence
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {summary && !check && (
        <div className="panel divide-y divide-line overflow-hidden">
          <div className="p-4 sm:p-5">
            <ColumnFields summary={summary} />
          </div>
          {(summary.issues.total > 0 || summary.unmatched.total > 0 || summary.warningCount > 0 || summary.skippedVouchers > 0) && (
            <div className="space-y-4 p-4 sm:p-5">
              <FileProblems summary={summary} />
            </div>
          )}
        </div>
      )}

      {selected && <EvidenceDrawer view={selected.evidence} onClose={() => setSelected(null)} />}
    </form>
  );
}
