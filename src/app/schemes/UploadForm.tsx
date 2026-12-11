"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { controlClass, labelClass } from "@/components/field-styles";
import { uploadCircular, type UploadState } from "./actions";

export function UploadForm({ brands }: { brands: { id: string; name: string }[] }) {
  const [state, run, pending] = useActionState<UploadState, FormData>(uploadCircular, null);
  return (
    <form action={run} className="space-y-4 rounded-sheet border border-line bg-sheet p-4 sm:p-6">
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
      <div className="space-y-2">
        <label htmlFor="file" className={`${labelClass} block`}>
          Scheme circular
        </label>
        <input
          id="file"
          name="file"
          type="file"
          accept="application/pdf,image/jpeg,image/png"
          required
          className={controlClass}
        />
        <p className="font-sans text-sm text-ink-muted">A PDF, or a JPEG or PNG photo. Up to 10 MB.</p>
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "Reading the circular" : "Read circular"}
      </Button>
      {state?.error && (
        <p role="alert" className="font-sans text-violation">
          {state.error}
        </p>
      )}
    </form>
  );
}
