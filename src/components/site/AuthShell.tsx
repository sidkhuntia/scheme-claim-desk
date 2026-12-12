import type { ReactNode } from "react";
import { BrandMark } from "@/components/desk/BrandMark";

export interface AuthShellProps {
  children: ReactNode;
  headerAction?: ReactNode;
}

export function AuthShell({ children, headerAction }: AuthShellProps) {
  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <header className="border-b border-line bg-sheet">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <BrandMark href="/" size="sm" />
          {headerAction}
        </div>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center px-4 py-10 sm:px-6 sm:py-16">
        <div className="w-full max-w-[27.5rem]">{children}</div>
      </main>

      <footer className="border-t border-line bg-sheet/70">
        <div className="mx-auto w-full max-w-5xl px-4 py-5 text-center sm:px-6">
          <p className="font-sans text-sm text-ink-muted">
            Private to your distributor. Every calculation runs deterministically against circulars you confirm.
          </p>
        </div>
      </footer>
    </div>
  );
}
