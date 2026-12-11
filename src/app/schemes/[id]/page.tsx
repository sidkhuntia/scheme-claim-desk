import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CircleAlert, CircleCheck, CircleX, UserCheck } from "lucide-react";
import { ActionForm } from "@/components/ActionForm";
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
import { loadCatalogue, loadVersion } from "@/intake/store";
import { CircularText } from "./CircularText";
import { FieldControl } from "./FieldControl";
import { confirmRule, editAsNewVersion, editVersion, saveAsUnsupported } from "./actions";

export const metadata: Metadata = { title: "Rule card | Scheme Claim Desk" };
export const dynamic = "force-dynamic";

const AI_CODES: AiError[] = ["limit_reached", "timeout", "model_failed", "invalid_output", "unreadable_document"];

const TONE: Record<Tone, { icon: typeof CircleCheck; className: string }> = {
  ok: { icon: CircleCheck, className: "text-ok" },
  own: { icon: UserCheck, className: "text-ink-muted" },
  check: { icon: CircleAlert, className: "text-check" },
  bad: { icon: CircleX, className: "text-violation" },
};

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
  const aiNotice = AI_CODES.includes(ai as AiError) ? messageFor(ai as AiError) : null;

  const keys = draft.type === "unsupported" ? [] : FIELD_KEYS.filter((k) => ALLOWED_FIELDS[draft.type as Exclude<typeof draft.type, "unsupported">].includes(k));
  const questions = new Set(ambiguitiesOf(draft).map((q) => q.key));
  const edit = (formAction: typeof editVersion) => formAction.bind(null, id);

  const textDocument = view.circular?.document.hasTextLayer
    ? view.circular.document
    : draft.transcript
      ? { pages: [{ page: 1, text: draft.transcript }], hasTextLayer: true }
      : view.circular?.document.pages.length
        ? { ...view.circular.document, hasTextLayer: true }
        : null;

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 xl:px-0">
      <Link href="/schemes" className="font-sans text-sm text-stamp">
        All schemes
      </Link>
      <h1 className="heading mt-2">
        {view.schemeCode.startsWith("UNREAD-") ? "New circular" : view.schemeCode}{" "}
        <span className="font-medium text-ink-muted">v{view.version}</span>
      </h1>
      <p className="mt-1 font-sans text-ink-muted">
        {view.brand.name} · {view.status === "confirmed" ? "Confirmed. This version no longer changes." : view.status === "unsupported" ? "Saved as not supported yet." : "Needs your review before it is used."}
      </p>

      {aiNotice && (
        <p role="alert" className="mt-4 flex gap-2 font-sans text-violation">
          <CircleX aria-hidden className="mt-0.5 size-5 shrink-0" />
          {aiNotice}
        </p>
      )}

      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-10">
          <section aria-labelledby="type-heading">
            <h2 id="type-heading" className="font-sans text-xl font-bold">
              Scheme type
            </h2>
            {editable ? (
              <ActionForm action={edit(editVersion)} className="mt-3 flex flex-wrap items-end gap-3">
                <input type="hidden" name="kind" value="type" />
                <div className="min-w-0 flex-1 space-y-2">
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
                <Button type="submit" variant="outline">
                  Set type
                </Button>
              </ActionForm>
            ) : (
              <p className="mt-2">{SCHEME_TYPE_LABELS[draft.type]}</p>
            )}
            {draft.type === "unsupported" && (
              <p className="mt-2">
                {draft.readAs === "other_type"
                  ? "This circular does not describe a scheme type the app supports yet."
                  : "The circular was not read. Choose its type and enter the details, or save it as not supported."}
              </p>
            )}
          </section>

          {keys.length > 0 && (
            <section aria-labelledby="fields-heading">
              <h2 id="fields-heading" className="font-sans text-xl font-bold">
                What the circular says
              </h2>
              <ul className="mt-3 divide-y divide-line border-y border-line">
                {keys.map((key: FieldKey) => {
                  const field = draft.fields[key];
                  const status = field ? statusOf(field) : null;
                  const Tone = status ? TONE[status.tone] : null;
                  const asked = questions.has(key as "valueBasis" | "combinable");
                  return (
                    <li key={key} id={`field-${key}`} className="py-4">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                        <h3 className="font-sans font-semibold">{FIELD_LABELS[key]}</h3>
                        {status && Tone && (
                          <p className={`flex items-center gap-1.5 font-sans text-sm ${Tone.className}`}>
                            <Tone.icon aria-hidden className="size-4 shrink-0" />
                            {status.text}
                          </p>
                        )}
                      </div>

                      {field ? (
                        <p className="mt-1 font-sans text-lg">{describeValue(key, field.value)}</p>
                      ) : (
                        <p className="mt-1 font-sans text-ink-muted">
                          {asked ? "The circular does not say. Answer this before confirming." : "Not in the circular."}
                        </p>
                      )}

                      {field?.quote && (
                        <blockquote className="mt-2 border-l-2 border-line pl-3 text-sm">
                          <span className={field.status === "unverified" ? "quote-unverified" : ""}>{field.quote}</span>
                          <span className="font-sans text-ink-muted"> · page {field.page}</span>
                          {field.status !== "unverified" && textDocument && (
                            <>
                              {" "}
                              <a href={`#quote-${key}`} className="font-sans text-stamp">
                                Show in circular
                              </a>
                            </>
                          )}
                        </blockquote>
                      )}

                      {editable && (
                        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
                          {field && (field.status === "transcribed" || field.status === "unverified") && (
                            <ActionForm action={edit(editVersion)}>
                              <input type="hidden" name="kind" value="tick" />
                              <input type="hidden" name="key" value={key} />
                              <Button type="submit" size="sm" variant="outline">
                                {field.status === "transcribed" ? "I checked it, it is right" : "Keep this value"}
                              </Button>
                            </ActionForm>
                          )}
                          <details open={asked} className="min-w-0 flex-1 basis-72">
                            <summary className="min-h-11 cursor-pointer font-sans text-stamp">
                              {field ? "Change" : "Enter"}
                            </summary>
                            <ActionForm action={edit(editVersion)} className="mt-2 space-y-3">
                              <input type="hidden" name="kind" value="set" />
                              <input type="hidden" name="key" value={key} />
                              <label htmlFor={`raw-${key}`} className="sr-only">
                                {FIELD_LABELS[key]}
                              </label>
                              <FieldControl fieldKey={key} value={field?.value} id={`raw-${key}`} />
                              <Button type="submit" size="sm">
                                Save
                              </Button>
                            </ActionForm>
                            {field && !asked && (
                              <ActionForm action={edit(editVersion)} className="mt-2">
                                <input type="hidden" name="kind" value="clear" />
                                <input type="hidden" name="key" value={key} />
                                <Button type="submit" size="sm" variant="ghost">
                                  Remove
                                </Button>
                              </ActionForm>
                            )}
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
            <section aria-labelledby="products-heading">
              <h2 id="products-heading" className="font-sans text-xl font-bold">
                Your items
              </h2>
              <p className="mt-1">Each product in the circular, matched to the items in your catalogue.</p>
              <ul className="mt-3 divide-y divide-line border-y border-line">
                {(
                  [
                    ["covered", "Covered", mapping.covered],
                    ["excluded", "Excluded", mapping.excluded],
                    ["free", "Free product", mapping.free ? [mapping.free] : []],
                  ] as [("covered" | "excluded" | "free"), string, Mapping[]][]
                ).flatMap(([list, label, items]) =>
                  items.map((m) => (
                    <li key={`${list}-${m.wording}`} className="py-4">
                      <p className="font-sans text-sm text-ink-muted">{label}</p>
                      <p className="font-sans font-semibold">{m.wording}</p>
                      <p className="mt-1">
                        {m.skuIds.length === 0 ? (
                          <span className="text-violation">No item matched.</span>
                        ) : (
                          <>
                            {m.skuIds.slice(0, 4).map((s) => nameOf.get(s) ?? "Unknown item").join(", ")}
                            {m.skuIds.length > 4 && ` and ${m.skuIds.length - 4} more`}
                            <span className="font-sans text-sm text-ink-muted">
                              {" "}
                              ({m.skuIds.length} {m.skuIds.length === 1 ? "item" : "items"}, {m.via === "user" ? "chosen by you" : "matched by name and pack size"})
                            </span>
                          </>
                        )}
                      </p>
                      {editable && (
                        <details className="mt-2">
                          <summary className="min-h-11 cursor-pointer font-sans text-stamp">Change items</summary>
                          <ActionForm action={edit(editVersion)} className="mt-2 space-y-3">
                            <input type="hidden" name="kind" value="map" />
                            <input type="hidden" name="list" value={list} />
                            <input type="hidden" name="wording" value={m.wording} />
                            <ul className="max-h-64 space-y-1 overflow-y-auto rounded-control border border-line bg-sheet p-3">
                              {catalogue.map((c) => (
                                <li key={c.id}>
                                  <label className="flex min-h-9 items-center gap-2 font-sans">
                                    <input type="checkbox" name="skuIds" value={c.id} defaultChecked={m.skuIds.includes(c.id)} className="size-4" />
                                    {c.name}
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
                  )),
                )}
              </ul>
            </section>
          )}

          <section aria-labelledby="confirm-heading">
            <h2 id="confirm-heading" className="font-sans text-xl font-bold">
              Confirm
            </h2>
            {editable ? (
              <>
                {ready.blockers.length + ready.mappingBlockers.length > 0 ? (
                  <>
                    <p className="mt-1">Before this can be confirmed:</p>
                    <ul className="mt-2 list-disc space-y-1 pl-5">
                      {[...ready.blockers, ...ready.mappingBlockers].map((b, i) => (
                        <li key={i}>{describeBlocker(b)}</li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <p className="mt-1">
                    Every value is checked. Once confirmed, this version never changes. An edit later makes a new
                    version, and invoices already checked keep the version they were checked against.
                  </p>
                )}
                <div className="mt-4 flex flex-wrap gap-3">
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
              <form action={editAsNewVersion.bind(null, id)} className="mt-3">
                <Button type="submit" variant="outline">
                  Edit as a new version
                </Button>
              </form>
            ) : (
              <p className="mt-1">Invoices for this scheme are not checked until its type is supported.</p>
            )}
          </section>
        </div>

        <aside aria-label="The circular" className="min-w-0 lg:sticky lg:top-24 lg:self-start">
          <h2 className="font-sans text-xl font-bold">The circular</h2>
          {view.circular && (
            <p className="mt-1 font-sans text-sm text-ink-muted">
              {view.circular.fileName}
              {original && (
                <>
                  {" · "}
                  <a href={original} className="text-stamp" target="_blank" rel="noreferrer">
                    Open the original
                  </a>
                </>
              )}
            </p>
          )}
          <div className="mt-3 rounded-sheet border border-line bg-sheet p-4 sm:p-6">
            {textDocument ? (
              <CircularText document={textDocument} draft={draft} />
            ) : (
              <p>This circular has no text to show. Open the original and enter the details by hand.</p>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
}
