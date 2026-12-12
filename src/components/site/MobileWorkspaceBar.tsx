"use client";

import { useState } from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { LogOut, Menu, X } from "lucide-react";
import { signOut } from "@/app/(auth)/actions";
import { BrandMark } from "@/components/desk/BrandMark";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogOverlay, DialogPortal, DialogTrigger } from "@/components/ui/dialog";
import { WorkspaceNavContent, type WorkspaceNavProps } from "./WorkspaceNavContent";

export function MobileWorkspaceBar({ tenantName, isDemo, userEmail }: WorkspaceNavProps) {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-sheet lg:hidden print:hidden">
      <div className="flex h-16 items-center justify-between gap-2 px-2.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-1">
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Open navigation menu"
                className="shrink-0 text-ink"
              >
                <Menu aria-hidden className="size-5" />
              </Button>
            </DialogTrigger>

            <DialogPortal>
              <DialogOverlay className="bg-ink/35 backdrop-blur-none duration-[200ms]" />
              <DialogPrimitive.Content
                data-slot="dialog-content"
                className="fixed inset-y-0 left-0 z-50 flex w-[min(20rem,88vw)] flex-col border-r border-line bg-sheet shadow-[var(--shadow-lift)] outline-none data-open:animate-in data-open:fade-in-0 data-open:slide-in-from-left data-closed:animate-out data-closed:fade-out-0 data-closed:slide-out-to-left duration-[200ms]"
              >
                <div className="flex h-16 items-center justify-between border-b border-line px-4">
                  <BrandMark href="/dashboard" size="sm" />
                  <DialogClose asChild>
                    <Button type="button" variant="ghost" size="icon" aria-label="Close navigation menu">
                      <X aria-hidden className="size-5" />
                    </Button>
                  </DialogClose>
                </div>

                <DialogPrimitive.Title className="sr-only">Workspace navigation</DialogPrimitive.Title>
                <DialogPrimitive.Description className="sr-only">
                  Navigate between sections of Scheme Claim Desk.
                </DialogPrimitive.Description>

                <WorkspaceNavContent
                  tenantName={tenantName}
                  isDemo={isDemo}
                  userEmail={userEmail}
                  navLabel="Mobile navigation"
                  onNavigate={() => setOpen(false)}
                />
              </DialogPrimitive.Content>
            </DialogPortal>
          </Dialog>

          <BrandMark href="/dashboard" size="sm" className="min-w-0 truncate" />
        </div>

        <form action={signOut} className="shrink-0">
          <button
            type="submit"
            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-control px-2.5 font-sans text-sm font-medium text-ink-muted transition-[color,background-color] duration-[160ms] ease-[var(--ease-out)] hover:bg-surface-subtle hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stamp"
          >
            <LogOut aria-hidden className="size-4 shrink-0" />
            <span>Sign out</span>
          </button>
        </form>
      </div>
    </header>
  );
}
