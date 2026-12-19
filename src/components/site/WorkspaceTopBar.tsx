"use client";

import { Fragment, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Dialog as DialogPrimitive } from "radix-ui";
import { ChevronRight, Menu, X } from "lucide-react";
import { BrandMark } from "@/components/desk/BrandMark";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogOverlay, DialogPortal, DialogTrigger } from "@/components/ui/dialog";
import { breadcrumbs } from "./nav";
import { WorkspaceNavContent, type WorkspaceNavProps } from "./WorkspaceNavContent";

// The 60px bar above every workspace page: the way back on desktop, the menu on a phone or tablet.
export function WorkspaceTopBar({ sampleLabel, ...nav }: WorkspaceNavProps & { sampleLabel?: string }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const trail = breadcrumbs(usePathname());

  return (
    <header className="sticky top-0 z-30 flex h-[60px] shrink-0 items-center gap-2 border-b border-line bg-sheet px-2 sm:px-4 lg:px-8 print:hidden">
      <div className="lg:hidden">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button ref={trigger} type="button" variant="ghost" size="icon" aria-label="Open navigation menu" className="shrink-0 text-ink">
              <Menu aria-hidden className="size-5" />
            </Button>
          </DialogTrigger>
          <DialogPortal>
            <DialogOverlay className="bg-ink/35 backdrop-blur-none duration-[200ms]" />
            <DialogPrimitive.Content
              data-slot="dialog-content"
              onCloseAutoFocus={(e) => {
                // Hand focus back to the menu button that opened the drawer.
                e.preventDefault();
                trigger.current?.focus();
              }}
              className="fixed inset-y-0 left-0 z-50 flex w-[min(20rem,88vw)] flex-col border-r border-line bg-sheet outline-none duration-[200ms] data-open:animate-in data-open:fade-in-0 data-open:slide-in-from-left data-closed:animate-out data-closed:fade-out-0 data-closed:slide-out-to-left"
            >
              <div className="flex h-[60px] shrink-0 items-center justify-between border-b border-line px-4">
                <BrandMark href="/dashboard" size="sm" />
                <DialogClose asChild>
                  <Button type="button" variant="ghost" size="icon" aria-label="Close navigation menu">
                    <X aria-hidden className="size-5" />
                  </Button>
                </DialogClose>
              </div>
              <DialogPrimitive.Title className="sr-only">Workspace navigation</DialogPrimitive.Title>
              <DialogPrimitive.Description className="sr-only">Move between the sections of Scheme Claim Desk.</DialogPrimitive.Description>
              <WorkspaceNavContent {...nav} navLabel="Mobile navigation" onNavigate={() => setOpen(false)} />
            </DialogPrimitive.Content>
          </DialogPortal>
        </Dialog>
      </div>

      <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
        <ol className="flex min-w-0 items-center gap-1.5 font-sans text-sm">
          <li className="hidden shrink-0 text-ink-faint sm:block lg:hidden">
            <BrandMark showWordmark={false} size="sm" />
          </li>
          {trail.map((crumb, i) => (
            <Fragment key={`${crumb.label}-${i}`}>
              {i > 0 && <ChevronRight aria-hidden className="size-3.5 shrink-0 text-ink-faint" />}
              <li className="min-w-0 truncate">
                {crumb.href ? (
                  <Link href={crumb.href} className="font-medium text-ink-secondary no-underline hover:text-stamp">
                    {crumb.label}
                  </Link>
                ) : (
                  <span aria-current="page" className="font-semibold text-ink">
                    {crumb.label}
                  </span>
                )}
              </li>
            </Fragment>
          ))}
        </ol>
      </nav>

      {sampleLabel && <p className="hidden shrink-0 font-sans text-xs font-medium text-ink-secondary md:block">{sampleLabel}</p>}
    </header>
  );
}
