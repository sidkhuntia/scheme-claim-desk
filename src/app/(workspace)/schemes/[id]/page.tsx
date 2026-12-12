import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AlertTriangle, CheckCircle2, ChevronDown, CircleX, ExternalLink, FileText } from "lucide-react";
import { ActionForm } from "@/components/ActionForm";
import { PageHeader } from "@/components/desk/PageHeader";
import { StatusPill, type StatusIcon, type StatusTone } from "@/components/desk/StatusPill";
import { controlClass, labelClass } from "@/components/field-styles";
import { Button } from "@/components/ui/button";
import { messageFor } from "@/lib/ai/guards";
import type { AiError } from "@/lib/ai/result";
import { userClient } from "@/lib/db";
import { createStorage } from "@/lib/storage/s3";
import { requireTenant } from "@/lib/tenancy";
import { ambiguitiesOf } from "@/intake/draft";
import { ALLOWED_FIELDS, FIELD_KEYS, FIELD_LABELS, type FieldKey } from "@/intake/fields";
import { describeValue, SCHEME_TYPE_LABELS } from "@/intake/input";
import { statusOf, type Tone } from "@/intake/labels";
import type { Mapping } from "@/intake/mapping";
import { describeBlocker, readiness } from "@/intake/state";
import { loadCatalogue, loadVersion, type VersionView } from "@/intake/store";
import { CircularText } from "./CircularText";
import { FieldControl } from "./FieldControl";
import { confirmRule, editAsNewVersion, editVersion, saveAsUnsupported } from "./actions";

export const metadata: Metadata = { title: "Rule card | Scheme Claim Desk" };
export const dynamic = "force-dynamic";

const AI_CODES: readonly AiError[] = [
  "limit_reached",
  "timeout",
  "model_failed",
  "invalid_output",
  "unreadable_document",
];

function isAiError(code: string | undefined): code is AiError {
  return code !== undefined && AI_CODES.some((c) => c === code);
}

function fieldPillMeta(tone: Tone): { tone: StatusTone; icon: StatusIcon } {
  switch (tone) {
    case "ok":
      return { tone: "ok", icon: "check" };
    case "own":
      return { tone: "neutral", icon: "user" };
    case "check":
      return { tone: "check", icon: "alert" };
    case "bad":
      return { tone: "violation", icon: "error" };
    default: {
      const _exhaustive: never = tone;
      return _exhaustive;
    }
  }
}

function versionStatusMeta(status: VersionView["status"]): {
  label: string;
  tone: StatusTone;
  icon: StatusIcon;
  detail: string;
} {
  switch (status) {
    case "confirmed":
      return {
        label: "Confirmed",
        tone: "ok",
        icon: "check",
        detail: "Confirmed. This version no longer changes.",
      };
    case "unsupported":
      return {
        label: "Not supported yet",
        tone: "neutral",
        icon: "alert",
        detail: "Saved as not supported yet.",
      };
    case "draft":
      return {
        label: "Needs review",
        tone: "check",
        icon: "clock",
        detail: "Needs your review before it is used.",
      };
    default: {
      const _exhaustive: never = status;
      return _exhaustive;
    }
  }
}

async function originalLink(s3Key: string | null) {
  if (!s3Key || !process.env.BUCKET_NAME) return null;
  try {
    return await createStorage().presignDownload(s3Key);
  } catch {
    return null;
  }
}

export default async function RuleCardPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ai?: string }>;
}) {
  const { id } = await params;
  const { ai } = await searchParams;
  await requireTenant();
  const db = await userClient();
  const view = await loadVersion(db, id);
  if (!view) notFound();

  const { draft, mapping } = view.state;
  const editable = view.status === "draft";
  const ready = readiness(view.state);
  const catalogue = await loadCatalogue(db, view.brand.id);
  const nameOf = new Map(catalogue.map((c) => [c.id, c.name]));
  const original = view.circular ? await originalLink(view.circular.s3Key) : null;
  const aiNotice = isAiError(ai) ? messageFor(ai) : null;

  const schemeType = draft.type;
  const keys = schemeType === "unsupported" ? [] : FIELD_KEYS.filter((k) => ALLOWED_FIELDS[schemeType].includes(k));
  const questions = new Set<FieldKey>(ambiguitiesOf(draft).map((q) => q.key));
  const edit = (formAction: typeof editVersion) => formAction.bind(null, id);

  const textDocument = view.circular?.document.hasTextLayer
    ? view.circular.document
    : draft.transcript
      ? { pages: [{ page: 1, text: draft.transcript }], hasTextLayer: true }
      : view.circular?.document.pages.length
        ? { ...view.circular.document, hasTextLayer: true }
        : null;

  const versionBadge = versionStatusMeta(view.status);
  const displayTitle = `${view.schemeCode.startsWith("UNREAD-") ? "New circular" : view.schemeCode} v${view.version}`;
  const verifiedFieldCount = keys.filter((k) => {
    const f = draft.fields[k];
    return f && (f.status === "verified" || f.status === "user");
  }).length;
  const totalBlockers = ready.blockers.length + ready.mappingBlockers.length;

  const mappingGroups: readonly [list: "covered" | "excluded" | "free", label: string, items: Mapping[]][] = [
    ["covered", "Covered", mapping.covered],
    ["excluded", "Excluded", mapping.excluded],
    ["free", "Free product", mapping.free ? [mapping.free] : []],
  ];
  const mappingEntries = mappingGroups.flatMap(([list, label, items]) =>
    items.map((m) => ({ list, label, mapping: m })),
  );

  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <PageHeader
        backLink={{ href: "/schemes", label: "All schemes" }}
        title={displayTitle}
        status={<StatusPill tone={versionBadge.tone} icon={versionBadge.icon} label={versionBadge.label} />}
        description={`${view.brand.name} · ${versionBadge.detail}`}
      />

      {aiNotice && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-sheet border border-violation/25 bg-violation-tint px-4 py-3 font-sans text-sm text-violation"
        >
          <CircleX aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>{aiNotice}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
        <div className="min-w-0 space-y-6">
          <section
            aria-labelledby="type-heading"
            className="overflow-hidden rounded-sheet border border-line bg-sheet shadow-[var(--shadow-sheet)]"
          >
            <div className="border-b border-line px-5 py-4 sm:px-6">
              <h2 id="type-heading" className="font-sans text-base font-semibold text-ink">
                Scheme type
              </h2>
            </div>

            <div className="px-5 py-4 sm:px-6">
              {editable ? (
                <ActionForm action={edit(editVersion)}>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <input type="hidden" name="kind" value="type" />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <label htmlFor="type" className={`${labelClass} sr-only`}>
                        Scheme type
                      </label>
                      <select id="type" name="type" defaultValue={draft.type} className={controlClass}>
                        {Object.entries(SCHEME_TYPE_LABELS).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <Button type="submit" variant="outline" className="w-full shrink-0 sm:w-auto">
                      Set type
                    </Button>
                  </div>
                </ActionForm>
              ) : (
                <p className="font-sans text-base font-semibold text-ink">{SCHEME_TYPE_LABELS[draft.type]}</p>
              )}

              {draft.type === "unsupported" && (
                <p className="mt-3 rounded-control border border-check/20 bg-check-tint px-3.5 py-2.5 font-sans text-sm text-check">
                  {draft.readAs === "other_type"
                    ? "This circular does not describe a scheme type the app supports yet."
                    : "The circular was not read. Choose its type and enter the details, or save it as not supported."}
                </p>
              )}
            </div>
          </section>

          {keys.length > 0 && (
            <section
              aria-labelledby="fields-heading"
              className="overflow-hidden rounded-sheet border border-line bg-sheet shadow-[var(--shadow-sheet)]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4 sm:px-6">
                <h2 id="fields-heading" className="font-sans text-base font-semibold text-ink">
                  What the circular says
                </h2>
                <p className="tabular font-sans text-sm text-ink-muted">
                  {verifiedFieldCount} of {keys.length} verified
                </p>
              </div>

              <ul className="divide-y divide-line">
                {keys.map((key: FieldKey) => {
                  const field = draft.fields[key];
                  const status = field ? statusOf(field) : null;
                  const pill = status ? fieldPillMeta(status.tone) : null;
                  const asked = questions.has(key);

                  return (
                    <li key={key} id={`field-${key}`} className="px-5 py-4 sm:px-6">
                      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                        <h3 className="font-sans text-sm font-semibold text-ink-muted">{FIELD_LABELS[key]}</h3>
                        {status && pill ? (
                          <StatusPill tone={pill.tone} icon={pill.icon} label={status.text} />
                        ) : asked ? (
                          <StatusPill tone="check" icon="alert" label="Answer required" />
                        ) : null}
                      </div>

                      {field ? (
                        <p className="tabular mt-2 font-sans text-base font-semibold text-ink">
                          {describeValue(key, field.value)}
                        </p>
                      ) : (
                        <p className="mt-2 font-sans text-sm text-ink-muted">
                          {asked ? "The circular does not say. Answer this before confirming." : "Not in the circular."}
                        </p>
                      )}

                      {field?.quote && (
                        <blockquote
                          className={`mt-3 border-l-2 px-3.5 py-2.5 font-serif text-sm text-ink ${
                            field.status === "unverified"
                              ? "border-violation/50 bg-violation-tint/40"
                              : "border-highlighter bg-surface-subtle/60"
                          }`}
                        >
                          <span className={field.status === "unverified" ? "quote-unverified" : ""}>{field.quote}</span>
                          <span className="tabular ml-1.5 font-sans text-sm text-ink-muted">
                            · page {field.page}
                          </span>
                          {field.status !== "unverified" && textDocument && (
                            <a
                              href={`#quote-${key}`}
                              className="ml-2 inline-flex items-center font-sans text-sm font-semibold text-stamp no-underline hover:underline"
                            >
                              Show in circular
                            </a>
                          )}
                        </blockquote>
                      )}

                      {editable && (
                        <div className="mt-3.5 space-y-3">
                          {field && (field.status === "transcribed" || field.status === "unverified") && (
                            <ActionForm action={edit(editVersion)}>
                              <input type="hidden" name="kind" value="tick" />
                              <input type="hidden" name="key" value={key} />
                              <Button type="submit" size="sm" variant="outline">
                                {field.status === "transcribed" ? "I checked it, it is right" : "Keep this value"}
                              </Button>
                            </ActionForm>
                          )}

                          <details open={asked} className="group">
                            <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 font-sans text-sm font-semibold text-stamp select-none hover:underline [&::-webkit-details-marker]:hidden">
                              <span>{field ? "Change" : "Enter"}</span>
                              <ChevronDown
                                aria-hidden
                                className="size-4 transition-transform duration-[160ms] group-open:rotate-180"
                              />
                            </summary>

                            <div className="mt-2 space-y-3 border-t border-line pt-3">
                              <ActionForm action={edit(editVersion)} className="space-y-3">
                                <input type="hidden" name="kind" value="set" />
                                <input type="hidden" name="key" value={key} />
                                <label htmlFor={`raw-${key}`} className="sr-only">
                                  {FIELD_LABELS[key]}
                                </label>
                                <FieldControl fieldKey={key} value={field?.value} id={`raw-${key}`} />
                                <div className="flex flex-wrap items-center gap-2">
                                  <Button type="submit" size="sm">
                                    Save
                                  </Button>
                                </div>
                              </ActionForm>

                              {field && !asked && (
                                <ActionForm action={edit(editVersion)}>
                                  <input type="hidden" name="kind" value="clear" />
                                  <input type="hidden" name="key" value={key} />
                                  <Button type="submit" size="sm" variant="ghost">
                                    Remove
                                  </Button>
                                </ActionForm>
                              )}
                            </div>
                          </details>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {draft.type !== "unsupported" && (
            <section
              aria-labelledby="products-heading"
              className="overflow-hidden rounded-sheet border border-line bg-sheet shadow-[var(--shadow-sheet)]"
            >
              <div className="border-b border-line px-5 py-4 sm:px-6">
                <h2 id="products-heading" className="font-sans text-base font-semibold text-ink">
                  Your items
                </h2>
                <p className="mt-1 font-sans text-sm text-ink-muted">
                  Each product in the circular, matched to the items in your catalogue.
                </p>
              </div>

              {mappingEntries.length === 0 ? (
                <p className="px-5 py-5 font-sans text-sm text-ink-muted sm:px-6">
                  No products listed in the circular yet.
                </p>
              ) : (
                <ul className="divide-y divide-line">
                  {mappingEntries.map(({ list, label, mapping: m }) => (
                    <li key={`${list}-${m.wording}`} className="px-5 py-4 sm:px-6">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-sans text-sm font-medium text-ink-muted">{label}</p>
                          <p className="mt-0.5 font-sans text-base font-semibold text-ink">{m.wording}</p>
                        </div>
                        {m.skuIds.length === 0 ? (
                          <StatusPill tone="violation" icon="error" label="No item matched" />
                        ) : (
                          <StatusPill
                            tone="ok"
                            icon={m.via === "user" ? "user" : "check"}
                            label={`${m.skuIds.length} ${m.skuIds.length === 1 ? "item" : "items"}`}
                          />
                        )}
                      </div>

                      <p className="mt-2 font-sans text-sm text-ink">
                        {m.skuIds.length === 0 ? (
                          <span className="text-violation">Select the matching items from your catalogue below.</span>
                        ) : (
                          <>
                            <span>
                              {m.skuIds
                                .slice(0, 4)
                                .map((s) => nameOf.get(s) ?? "Unknown item")
                                .join(", ")}
                              {m.skuIds.length > 4 && ` and ${m.skuIds.length - 4} more`}
                            </span>
                            <span className="text-ink-muted">
                              {" "}
                              ({m.via === "user" ? "chosen by you" : "matched by name and pack size"})
                            </span>
                          </>
                        )}
                      </p>

                      {editable && (
                        <details className="group mt-3">
                          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 font-sans text-sm font-semibold text-stamp select-none hover:underline [&::-webkit-details-marker]:hidden">
                            <span>Change items</span>
                            <ChevronDown
                              aria-hidden
                              className="size-4 transition-transform duration-[160ms] group-open:rotate-180"
                            />
                          </summary>

                          <ActionForm action={edit(editVersion)} className="mt-2 space-y-3">
                            <input type="hidden" name="kind" value="map" />
                            <input type="hidden" name="list" value={list} />
                            <input type="hidden" name="wording" value={m.wording} />
                            <ul className="max-h-64 divide-y divide-line overflow-y-auto rounded-control border border-line bg-paper/40">
                              {catalogue.map((c) => (
                                <li key={c.id}>
                                  <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3.5 py-2 font-sans text-sm text-ink transition-[background-color] duration-[160ms] hover:bg-surface-subtle/60">
                                    <input
                                      type="checkbox"
                                      name="skuIds"
                                      value={c.id}
                                      defaultChecked={m.skuIds.includes(c.id)}
                                      className="size-4 shrink-0 accent-stamp"
                                    />
                                    <span className="min-w-0">{c.name}</span>
                                  </label>
                                </li>
                              ))}
                            </ul>
                            <Button type="submit" size="sm">
                              Save items
                            </Button>
                          </ActionForm>
                        </details>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          <section
            aria-labelledby="confirm-heading"
            className="overflow-hidden rounded-sheet border border-line bg-sheet shadow-[var(--shadow-sheet)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4 sm:px-6">
              <h2 id="confirm-heading" className="font-sans text-base font-semibold text-ink">
                Confirm
              </h2>
              {editable ? (
                ready.canConfirm ? (
                  <StatusPill tone="ok" icon="check" label="Ready to confirm" />
                ) : (
                  <StatusPill
                    tone="check"
                    icon="alert"
                    label={`${totalBlockers} ${totalBlockers === 1 ? "item left" : "items left"}`}
                  />
                )
              ) : (
                <StatusPill tone={versionBadge.tone} icon={versionBadge.icon} label={versionBadge.label} />
              )}
            </div>

            <div className="space-y-4 px-5 py-5 sm:px-6">
              {editable ? (
                <>
                  {totalBlockers > 0 ? (
                    <div className="rounded-control border border-check/25 bg-check-tint px-4 py-3.5 font-sans text-sm text-check">
                      <p className="flex items-center gap-2 font-semibold">
                        <AlertTriangle aria-hidden className="size-4 shrink-0" />
                        <span>Before this can be confirmed:</span>
                      </p>
                      <ul className="mt-2 list-disc space-y-1 pl-5 text-ink">
                        {[...ready.blockers, ...ready.mappingBlockers].map((b, i) => (
                          <li key={i}>{describeBlocker(b)}</li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <div className="flex items-start gap-2.5 rounded-control border border-ok/25 bg-ok-tint px-4 py-3.5 font-sans text-sm text-ok">
                      <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0" />
                      <p className="text-ink">
                        Every value is checked. Once confirmed, this version never changes. An edit later makes a new
                        version, and invoices already checked keep the version they were checked against.
                      </p>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-3">
                    <ActionForm action={confirmRule.bind(null, id)}>
                      <Button type="submit" disabled={!ready.canConfirm}>
                        Confirm rule version
                      </Button>
                    </ActionForm>
                    {draft.type === "unsupported" && (
                      <ActionForm action={saveAsUnsupported.bind(null, id)}>
                        <Button type="submit" variant="outline">
                          Save as not supported yet
                        </Button>
                      </ActionForm>
                    )}
                  </div>
                </>
              ) : view.status === "confirmed" ? (
                <div className="space-y-3">
                  <p className="font-sans text-sm text-ink-muted">
                    Confirmed rule versions are locked so past invoice checks and claims keep an exact audit trail.
                    Starting an edit creates version {view.version + 1} as a new draft.
                  </p>
                  <form action={editAsNewVersion.bind(null, id)}>
                    <Button type="submit" variant="outline">
                      Edit as a new version
                    </Button>
                  </form>
                </div>
              ) : (
                <p className="font-sans text-sm text-ink-muted">
                  Invoices for this scheme are not checked until its type is supported.
                </p>
              )}
            </div>
          </section>
        </div>

        <aside
          aria-label="The circular"
          className="min-w-0 overflow-hidden rounded-sheet border border-line bg-sheet shadow-[var(--shadow-sheet)] lg:sticky lg:top-6 lg:self-start"
        >
          <div className="border-b border-line bg-surface-subtle/50 px-5 py-4 sm:px-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2">
                <FileText aria-hidden className="size-4 shrink-0 text-stamp" />
                <h2 className="font-sans text-base font-semibold text-ink">The circular</h2>
              </div>
              {original && (
                <a
                  href={original}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-11 shrink-0 items-center gap-1 font-sans text-sm font-semibold text-stamp no-underline hover:underline"
                >
                  <span>Open original</span>
                  <ExternalLink aria-hidden className="size-3.5" />
                </a>
              )}
            </div>
            {view.circular && (
              <p title={view.circular.fileName} className="mt-1 truncate font-sans text-sm text-ink-muted">
                {view.circular.fileName}
              </p>
            )}
          </div>

          <div className="px-5 py-5 sm:px-6 lg:max-h-[calc(100vh-9.5rem)] lg:overflow-y-auto">
            {textDocument ? (
              <CircularText document={textDocument} draft={draft} />
            ) : (
              <p className="font-sans text-sm text-ink-muted">
                This circular has no text to show. Open the original and enter the details by hand.
              </p>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
}
