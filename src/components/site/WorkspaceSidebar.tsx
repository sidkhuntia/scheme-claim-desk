"use client";

import { BrandMark } from "@/components/desk/BrandMark";
import { WorkspaceNavContent, type WorkspaceNavProps } from "./WorkspaceNavContent";

export function WorkspaceSidebar({ tenantName, isDemo, userEmail }: WorkspaceNavProps) {
  return (
    <aside
      aria-label="Workspace sidebar"
      className="hidden border-r border-line bg-sheet lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-[248px] lg:shrink-0 lg:flex-col print:hidden"
    >
      <div className="flex h-16 items-center border-b border-line px-4">
        <BrandMark href="/dashboard" size="sm" />
      </div>

      <WorkspaceNavContent
        tenantName={tenantName}
        isDemo={isDemo}
        userEmail={userEmail}
        navLabel="Main"
      />
    </aside>
  );
}
