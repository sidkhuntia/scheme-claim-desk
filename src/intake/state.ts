import type { SchemeType } from "@/engine";
import {
  ambiguitiesOf,
  clearField,
  confirmBlockers,
  confirmField,
  setByUser,
  type Blocker,
  type Draft,
} from "./draft";
import { ALLOWED_FIELDS, FIELD_LABELS, type FieldKey } from "./fields";
import { parseFieldInput } from "./input";
import { mapDraft, mappingBlockers, setMapping, type CatalogueItem, type MappingBlocker, type MappingSet } from "./mapping";

// Everything the rule card edits: the draft and the SKU mapping that goes with it.
export type IntakeState = { draft: Draft; mapping: MappingSet };

export type Edit =
  | { kind: "set"; key: FieldKey; raw: string }
  | { kind: "tick"; key: FieldKey }
  | { kind: "clear"; key: FieldKey }
  | { kind: "type"; type: SchemeType | "unsupported" }
  | { kind: "map"; list: "covered" | "excluded" | "free"; wording: string; skuIds: string[] };

export type Context = { catalogue: readonly CatalogueItem[]; brandName: string };

export const startState = (draft: Draft, ctx: Context, remembered?: MappingSet): IntakeState => ({
  draft,
  mapping: mapDraft(draft, ctx.catalogue, ctx.brandName, remembered),
});

function withType(draft: Draft, type: SchemeType | "unsupported"): Draft {
  if (type === "unsupported") return { ...draft, type, fields: {} };
  const allowed = new Set<FieldKey>(ALLOWED_FIELDS[type]);
  return {
    ...draft,
    type,
    fields: Object.fromEntries(Object.entries(draft.fields).filter(([k]) => allowed.has(k as FieldKey))),
  };
}

export function applyEdit(
  state: IntakeState,
  edit: Edit,
  ctx: Context,
): { ok: true; state: IntakeState } | { ok: false; message: string } {
  if (edit.kind === "map") {
    const known = new Set(ctx.catalogue.map((c) => c.id));
    if (!edit.skuIds.every((id) => known.has(id))) return { ok: false, message: "That item is not in the catalogue." };
    return { ok: true, state: { ...state, mapping: setMapping(state.mapping, edit.list, edit.wording, edit.skuIds) } };
  }

  let draft = state.draft;
  switch (edit.kind) {
    case "type":
      draft = withType(draft, edit.type);
      break;
    case "tick":
      draft = confirmField(draft, edit.key);
      break;
    case "clear":
      draft = clearField(draft, edit.key);
      break;
    case "set": {
      if (draft.type === "unsupported" || !ALLOWED_FIELDS[draft.type].includes(edit.key)) {
        return { ok: false, message: `${FIELD_LABELS[edit.key]} does not apply to this scheme type.` };
      }
      const parsed = parseFieldInput(edit.key, edit.raw);
      if (!parsed.ok) return parsed;
      draft = setByUser(draft, edit.key, parsed.value);
      break;
    }
  }
  return { ok: true, state: { draft, mapping: mapDraft(draft, ctx.catalogue, ctx.brandName, state.mapping) } };
}

export type Readiness = {
  blockers: Blocker[];
  mappingBlockers: MappingBlocker[];
  canConfirm: boolean;
  openQuestions: ReturnType<typeof ambiguitiesOf>;
};

export function readiness(state: IntakeState): Readiness {
  const blockers = confirmBlockers(state.draft);
  const mapping = state.draft.type === "unsupported" ? [] : mappingBlockers(state.mapping);
  return {
    blockers,
    mappingBlockers: mapping,
    canConfirm: blockers.length === 0 && mapping.length === 0,
    openQuestions: ambiguitiesOf(state.draft),
  };
}

export function describeBlocker(b: Blocker | MappingBlocker): string {
  switch (b.code) {
    case "unsupported_type":
      return "This scheme type is not supported yet. You can save it as not supported, or pick the closest type.";
    case "missing":
      return `${FIELD_LABELS[b.key]} is needed.`;
    case "unverified":
      return `${FIELD_LABELS[b.key]} could not be found in the circular. Correct it or confirm it.`;
    case "unchecked_transcript":
      return `${FIELD_LABELS[b.key]} was read from a picture. Check it against the picture, then tick it.`;
    case "ambiguity":
      return `Answer: ${b.key === "valueBasis" ? "does the value include GST?" : "can it be combined with other schemes?"}`;
    case "invalid":
      return b.message;
    case "unmapped":
      return `Map "${b.wording}" to at least one item in your catalogue.`;
    case "free_not_one":
      return `Pick exactly one item for the free product "${b.wording}" (now ${b.count}).`;
  }
}
