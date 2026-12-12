"use client";

import type { VariantProps } from "class-variance-authority";
import { Printer } from "lucide-react";
import { Button, type buttonVariants } from "@/components/ui/button";

export interface PrintButtonProps extends VariantProps<typeof buttonVariants> {
  label?: string;
  className?: string;
}

export function PrintButton({
  label = "Print or save as PDF",
  variant = "default",
  size = "default",
  className,
}: PrintButtonProps = {}) {
  return (
    <Button type="button" variant={variant} size={size} className={className} onClick={() => window.print()}>
      <Printer aria-hidden className="size-4" />
      {label}
    </Button>
  );
}
