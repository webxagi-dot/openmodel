import Link from "next/link";
import { redirect } from "next/navigation";

import { DeploymentRunDetailPanel } from "@/components/deployment-run-detail-panel";
import { SectionHeader } from "@/components/section-header";
import { getCurrentUser, hasPermission } from "@/lib/auth";
import { getDeploymentRunById } from "@/lib/deployment-runs";

export const dynamic = "force-dynamic";

export default async function DeploymentRunDetailPage({ params }: { params: { id: string } }) {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  const run = await getDeploymentRunById(params.id);

  if (!run) {
    redirect("/deployments");
  }

  if (!hasPermission(user, "workspace.manage", { organizationSlug: run.organization.slug })) {
    redirect("/access-denied");
  }

  return (
    <div className="page-shell container section-block">
      <SectionHeader
        eyebrow="Deployment run"
        title={run.title}
        description="Track the exact stage, destination health, operator notes, and rollback path for a single deployment execution."
      />

      <div className="card-actions">
        <Link href="/deployments" className="button button-secondary">
          Back to history
        </Link>
        <Link href={run.studioHref} className="button button-primary">
          Open in studio
        </Link>
        <Link href="/destinations" className="button button-secondary">
          Manage destinations
        </Link>
      </div>

      <DeploymentRunDetailPanel run={run} canManage={true} />
    </div>
  );
}
