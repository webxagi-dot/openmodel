import Link from "next/link";
import { redirect } from "next/navigation";

import { DeploymentDestinationsPanel } from "@/components/deployment-destinations-panel";
import { SectionHeader } from "@/components/section-header";
import { getCurrentUser, hasPermission } from "@/lib/auth";
import { listOrganizationDeploymentDestinations } from "@/lib/deployment-destinations";

export const dynamic = "force-dynamic";

export default async function DeploymentDestinationsPage() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  if (!user.organization || !hasPermission(user, "workspace.manage", { organizationSlug: user.organization.slug })) {
    redirect("/access-denied");
  }

  const destinations = await listOrganizationDeploymentDestinations(user.organization.slug);

  return (
    <div className="page-shell container section-block single-column narrow-layout">
      <SectionHeader
        eyebrow="Deployment destinations"
        title="Register the hosts your team deploys to"
        description="Save SSH targets, compose-backed GPU boxes, and Linux service hosts once so deployment studio can generate destination-specific launch commands, track health, and keep the current release pointer visible."
      />

      <div className="card-actions">
        <Link href={`/workspaces/${user.organization.slug}`} className="button button-secondary">
          Back to workspace
        </Link>
        <Link href="/deploy" className="button button-primary">
          Open deployment studio
        </Link>
      </div>

      <DeploymentDestinationsPanel destinations={destinations} />
    </div>
  );
}
