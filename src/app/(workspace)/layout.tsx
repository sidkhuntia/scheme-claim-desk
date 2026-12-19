import { WorkspaceSidebar } from "@/components/site/WorkspaceSidebar";
import { WorkspaceTopBar } from "@/components/site/WorkspaceTopBar";
import { SAMPLE_WORKSPACE_LABEL } from "@/demo/clock";
import { userClient } from "@/lib/db";
import { loadNavCounts } from "@/lib/nav-counts";
import { requireTenant } from "@/lib/tenancy";

export default async function WorkspaceLayout({ children }: LayoutProps<"/">) {
  const { user, tenant } = await requireTenant();
  const counts = await loadNavCounts(await userClient());
  const nav = { tenantName: tenant.name, isDemo: tenant.isDemo, userEmail: user.email, counts };

  return (
    <div className="flex min-h-screen bg-paper print:block print:bg-white">
      <WorkspaceSidebar {...nav} />
      <div className="flex min-w-0 flex-1 flex-col print:block">
        <WorkspaceTopBar {...nav} sampleLabel={tenant.isDemo ? SAMPLE_WORKSPACE_LABEL : undefined} />
        <div className="flex-1">{children}</div>
      </div>
    </div>
  );
}
