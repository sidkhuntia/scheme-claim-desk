"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { rememberOpener } from "./opener";

// A link that opens the evidence drawer (its href carries ?evidence=...) and remembers itself so
// that closing the drawer returns keyboard focus here.
export function EvidenceLink({ onClick, ...props }: ComponentProps<typeof Link>) {
  return (
    <Link
      {...props}
      scroll={false}
      onClick={(e) => {
        rememberOpener(e.currentTarget);
        onClick?.(e);
      }}
    />
  );
}
