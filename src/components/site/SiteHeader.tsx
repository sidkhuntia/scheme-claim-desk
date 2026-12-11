"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

const links = [
  { href: "/sign-in", label: "Sign in" },
];

export function SiteHeader() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 8);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  return (
    <header
      className={cn(
        "sticky top-0 z-20 border-b",
        scrolled ? "border-line bg-paper" : "border-transparent bg-transparent",
      )}
    >
      <div className="px-4 sm:px-6">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4">
          <Link
            href="/"
            className="font-sans text-2xl font-extrabold tracking-[-0.03em] text-ink no-underline"
          >
            Scheme Claim Desk
          </Link>
          <nav aria-label="Main" className="flex items-center sm:gap-2">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="flex min-h-11 items-center px-2 font-sans text-sm font-medium text-ink-muted no-underline hover:text-ink sm:px-3"
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </div>
      </div>
    </header>
  );
}
