import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"

const buttonVariants = cva(
  "group/button inline-flex cursor-pointer font-sans shrink-0 items-center justify-center rounded-control border border-transparent text-base font-semibold whitespace-nowrap no-underline transition-[color,background-color,border-color,transform] duration-[160ms] ease-[var(--ease-out)] select-none active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stamp disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-violation [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-stamp text-sheet shadow-xs hover:bg-stamp-hover",
        outline: "border-line bg-sheet text-ink hover:border-ink-muted/60 hover:bg-surface-subtle",
        ghost: "text-ink hover:bg-surface-subtle",
        destructive:
          "border-violation/40 bg-violation-tint text-violation hover:border-violation hover:bg-violation hover:text-sheet",
        link: "text-stamp underline decoration-stamp/40 underline-offset-4 hover:decoration-stamp",
      },
      size: {
        default: "h-11 gap-2 px-5 text-base",
        sm: "h-11 gap-1.5 px-4 text-sm",
        lg: "h-12 gap-2 px-6 text-base",
        icon: "size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
