export const labelClass = "font-sans text-sm font-semibold text-ink";

export const hintClass = "font-sans text-xs text-ink-faint";

export const errorClass = "font-sans text-sm font-medium text-violation";

// 16px on mobile so iOS does not zoom into the field, 14px from md.
export const controlClass =
  "block h-11 w-full min-w-0 rounded-control border border-line-strong bg-sheet px-3 font-sans text-[16px] text-ink placeholder:text-ink-faint transition-[border-color,background-color] duration-[140ms] ease-[var(--ease-out)] hover:border-ink-faint focus-visible:border-stamp focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-stamp aria-invalid:border-violation disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:opacity-60 md:h-[38px] md:text-sm";

export const textareaClass =
  "block min-h-24 w-full min-w-0 rounded-control border border-line-strong bg-sheet px-3 py-2.5 font-sans text-[16px] text-ink placeholder:text-ink-faint transition-[border-color,background-color] duration-[140ms] ease-[var(--ease-out)] hover:border-ink-faint focus-visible:border-stamp focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-stamp aria-invalid:border-violation disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:opacity-60 md:text-sm";
