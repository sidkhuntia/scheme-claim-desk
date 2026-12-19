"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, CircleX, FileStack } from "lucide-react";
import { monthLabel } from "@/claims/types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { formatInr } from "@/lib/format";
import { buildClaimsAction, previewClaimsAction, type BuildState, type PreviewState } from "./actions";

// Prepare claims in two steps: read what would be created, then create it. A filed claim is never
// touched, and drafts are rebuilt from the latest check.
export function BuildClaimsForm({ label }: { label: string }) {
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<PreviewState>(null);
  const [built, setBuilt] = useState<BuildState>(null);
  const [loading, startLoad] = useTransition();
  const [building, startBuild] = useTransition();

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) {
      setPreview(null);
      setBuilt(null);
      startLoad(async () => setPreview(await previewClaimsAction()));
    }
  };

  const rows = preview?.preview?.rows ?? [];
  const total = rows.reduce((n, r) => n + r.totalPaise, 0);
  const lines = rows.reduce((n, r) => n + r.lines, 0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button>
          <FileStack aria-hidden className="size-4" />
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Prepare claims</DialogTitle>
          <DialogDescription>
            One draft for each scheme and month, from the latest check. Claims you have filed are never changed.
          </DialogDescription>
        </DialogHeader>

        {loading || (!preview && !built) ? (
          <p role="status" className="font-sans text-sm text-ink-secondary">
            Reading the latest check
          </p>
        ) : built?.built ? (
          <div role="status" className="flex items-start gap-2 rounded-control border border-ok/25 bg-ok-tint px-3.5 py-3 font-sans text-sm text-ok">
            <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0" />
            <span className="tabular">
              {built.built.claims === 0
                ? "Nothing new to claim."
                : `${built.built.claims} draft ${built.built.claims === 1 ? "claim" : "claims"} created, ${built.built.lines.toLocaleString("en-IN")} lines, ${formatInr(built.built.totalPaise)}.`}
              {built.built.supplements > 0 && ` ${built.built.supplements} add to a month you already filed.`}
            </span>
          </div>
        ) : preview?.error ? (
          <p role="alert" className="flex items-start gap-2 rounded-control border border-violation/25 bg-violation-tint px-3.5 py-3 font-sans text-sm text-violation">
            <CircleX aria-hidden className="mt-0.5 size-4 shrink-0" />
            <span>{preview.error}</span>
          </p>
        ) : (
          <div className="space-y-4">
            {preview?.stale && (
              <p role="alert" className="flex items-start gap-2 rounded-control border border-check/25 bg-check-tint px-3.5 py-3 font-sans text-sm text-check">
                <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
                <span>
                  {preview.stale} These claims would rest on an out-of-date check.{" "}
                  <Link href="/results" className="font-semibold underline">
                    Check again first
                  </Link>
                </span>
              </p>
            )}

            {rows.length === 0 ? (
              <p className="font-sans text-sm text-ink-secondary">
                Nothing to claim. No line in the latest check qualifies, or every qualifying line is already in a filed claim.
              </p>
            ) : (
              <div className="max-h-[50vh] overflow-auto rounded-control border border-line">
                <table className="ledger">
                  <thead>
                    <tr>
                      <th scope="col">Scheme</th>
                      <th scope="col" className="hidden sm:table-cell">
                        Month
                      </th>
                      <th scope="col" className="num">
                        Lines
                      </th>
                      <th scope="col" className="num">
                        Claim
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={`${r.ruleVersionId}|${r.month}|${r.part}`}>
                        <td>
                          <span className="font-semibold">{r.schemeCode}</span>
                          {r.brandName && <span className="block text-ink-secondary">{r.brandName}</span>}
                          <span className="block text-ink-secondary sm:hidden">{monthLabel(r.month, r.part)}</span>
                        </td>
                        <td className="hidden whitespace-nowrap sm:table-cell">
                          {monthLabel(r.month, r.part)}
                          {r.part > 1 && <span className="block text-ink-secondary">Adds to a filed month</span>}
                        </td>
                        <td className="num">{r.lines.toLocaleString("en-IN")}</td>
                        <td className="num font-semibold">{formatInr(r.totalPaise, true)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="font-semibold">
                      <td className="px-4 py-2 sm:hidden">
                        Total
                      </td>
                      <td colSpan={2} className="hidden px-4 py-2 sm:table-cell">
                        Total
                      </td>
                      <td className="num">{lines.toLocaleString("en-IN")}</td>
                      <td className="num">{formatInr(total, true)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}

            {(preview?.preview?.replacesDrafts ?? 0) > 0 && (
              <p className="meta">
                {preview?.preview?.replacesDrafts} existing {preview?.preview?.replacesDrafts === 1 ? "draft is" : "drafts are"} replaced by these.
              </p>
            )}
          </div>
        )}

        {built?.error && (
          <p role="alert" className="font-sans text-sm text-violation">
            {built.error}
          </p>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>
            {built?.built ? "Close" : "Cancel"}
          </Button>
          {!built?.built && preview?.preview && rows.length > 0 && (
            <Button
              type="button"
              disabled={building}
              onClick={() => startBuild(async () => setBuilt(await buildClaimsAction()))}
            >
              {building ? "Creating" : `Create ${rows.length} draft ${rows.length === 1 ? "claim" : "claims"}`}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
