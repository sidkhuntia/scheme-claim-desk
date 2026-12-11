import { z } from "zod";
import { isIstDate } from "./dates";

export type Provenanced<T> = {
  value: T;
  quote: string;
  page: number;
  // "verified": the quote was found in the circular text. "user": a person typed or confirmed it.
  source: "verified" | "user";
};

const provenanced = <S extends z.ZodType>(value: S) =>
  z.object({
    value,
    quote: z.string(),
    page: z.number().int().positive(),
    source: z.enum(["verified", "user"]),
  });

const isoDate = z.string().refine(isIstDate, "not a calendar date");
const names = z.array(z.string().min(1)).min(1);
const basisPoints = z.number().int().min(1).max(10000);

const slab = z.object({ minPaise: z.number().int().nonnegative(), percentBp: basisPoints });

const common = {
  schemeCode: provenanced(z.string().min(1)),
  validFrom: provenanced(isoDate),
  validTo: provenanced(isoDate),
  coveredSkus: provenanced(names),
  excludedSkus: provenanced(names).optional(),
  claimDeadline: provenanced(isoDate).optional(),
  combinable: provenanced(z.boolean()).optional(),
  valueBasis: provenanced(z.enum(["pre_gst", "post_gst"])).optional(),
};

const slabMonthlyValue = z.object({
  ...common,
  type: z.literal("slab_monthly_value"),
  slabs: provenanced(
    z
      .array(slab)
      .min(1)
      .refine(
        (s) => s.every((x, i) => i === 0 || x.minPaise > s[i - 1].minPaise),
        "slabs must be in ascending order of minimum value",
      )
      .refine(
        (s) => s.every((x, i) => i === 0 || x.percentBp >= s[i - 1].percentBp),
        "a higher slab must not give a lower percentage",
      ),
  ),
});

const freeGoods = z.object({
  ...common,
  type: z.literal("free_goods"),
  buyQty: provenanced(z.number().int().positive()),
  freeQty: provenanced(z.number().int().positive()),
  freeSku: provenanced(z.string().min(1)).optional(),
});

const flatPercent = z.object({
  ...common,
  type: z.literal("flat_percent"),
  percentBp: provenanced(basisPoints),
});

export const schemeRuleSchema = z
  .discriminatedUnion("type", [slabMonthlyValue, freeGoods, flatPercent])
  .refine((r) => r.validFrom.value <= r.validTo.value, {
    message: "validFrom is after validTo",
    path: ["validTo"],
  })
  .refine((r) => !r.claimDeadline || r.claimDeadline.value >= r.validTo.value, {
    message: "claim deadline is before the scheme ends",
    path: ["claimDeadline"],
  });

export type SchemeRule = z.infer<typeof schemeRuleSchema>;
export type SchemeType = SchemeRule["type"];
export const SCHEME_TYPES: readonly SchemeType[] = ["slab_monthly_value", "free_goods", "flat_percent"];
