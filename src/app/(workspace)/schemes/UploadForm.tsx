"use client";

import { useActionState } from "react";
import { CircleX } from "lucide-react";
import { DropzoneInput } from "@/components/desk/DropzoneInput";
import { controlClass, labelClass } from "@/components/field-styles";
import { Button } from "@/components/ui/button";
import { uploadCircular, type UploadState } from "./actions";

export function UploadForm({ brands }: { brands: { id: string; name: string }[] }) {
  const [state, run, pending] = useActionState<UploadState, FormData>(uploadCircular, null);

  return (
    <section
      aria-labelledby="add-circular-heading"
      className="overflow-hidden rounded-sheet border border-line bg-sheet shadow-[var(--shadow-sheet)]"
    >
      <div className="border-b border-line px-5 py-4 sm:px-6">
        <h2 id="add-circular-heading" className="font-sans text-base font-semibold text-ink">
          Add a circular
        </h2>
        <p className="mt-1 font-sans text-sm text-ink-muted">
          Upload a brand PDF or WhatsApp photo to extract scheme rules with page citations.
        </p>
      </div>

      <form action={run} className="space-y-4 px-5 py-5 sm:px-6">
        <fieldset disabled={pending} className="space-y-4">
          <div className="space-y-2">
            <label htmlFor="brandId" className={`${labelClass} block`}>
              Brand
            </label>
            <select id="brandId" name="brandId" required className={controlClass} defaultValue="">
              <option value="" disabled>
                Choose a brand
              </option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <DropzoneInput
            id="file"
            name="file"
            label="Scheme circular"
            accept="application/pdf,image/jpeg,image/png"
            hint="A PDF, or a JPEG or PNG photo. Up to 10 MB."
            required
            disabled={pending}
          />
        </fieldset>

        <Button type="submit" disabled={pending} className="w-full sm:w-auto">
          {pending ? "Reading the circular" : "Read circular"}
        </Button>

        {state?.error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-control border border-violation/25 bg-violation-tint px-3.5 py-2.5 font-sans text-sm text-violation"
          >
            <CircleX aria-hidden className="mt-0.5 size-4 shrink-0" />
            <span>{state.error}</span>
          </div>
        )}
      </form>
    </section>
  );
}
