import { DemoBar } from "@/components/site/DemoBar";
import { MobileWorkspaceBar } from "@/components/site/MobileWorkspaceBar";
import { WorkspaceSidebar } from "@/components/site/WorkspaceSidebar";
import { requireTenant } from "@/lib/tenancy";

export default async function WorkspaceLayout({ children }: LayoutProps<"/">) {
  const { user, tenant } = await requireTenant();

  return (
    <div className="flex min-h-screen bg-paper print:block print:bg-white">
      <WorkspaceSidebar tenantName={tenant.name} isDemo={tenant.isDemo} userEmail={user.email} />
      <div className="flex min-w-0 flex-1 flex-col print:block">
        <MobileWorkspaceBar tenantName={tenant.name} isDemo={tenant.isDemo} userEmail={user.email} />
        {tenant.isDemo && <DemoBar />}
        <div className="flex-1">{children}</div>
      </div>
    </div>
  );
}
