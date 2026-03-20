import Link from "next/link";
import { redirect } from "next/navigation";

import { DeploymentRunsPanel } from "@/components/deployment-runs-panel";
import { SectionHeader } from "@/components/section-header";
import { getCurrentUser, hasPermission } from "@/lib/auth";
import { listOrganizationDeploymentDestinations } from "@/lib/deployment-destinations";
import { getOrganizationDeploymentRunMetrics, listOrganizationDeploymentRuns } from "@/lib/deployment-runs";

export const dynamic = "force-dynamic";

export default async function DeploymentsPage({
  searchParams
}: {
  searchParams?: { run?: string };
}) {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  if (!user.organization || !hasPermission(user, "workspace.manage", { organizationSlug: user.organization.slug })) {
    redirect("/access-denied");
  }

  const [runs, metrics, destinations] = await Promise.all([
    listOrganizationDeploymentRuns({
      organizationSlug: user.organization.slug,
      limit: 40
    }),
    getOrganizationDeploymentRunMetrics(user.organization.slug),
    listOrganizationDeploymentDestinations(user.organization.slug)
  ]);

  const healthyDestinations = destinations.filter((destination) => destination.healthStatus === "healthy").length;
  const activeDestinations = destinations.filter((destination) => {
    const status = destination.latestRun?.status;
    return status === "preparing" || status === "running" || status === "verifying" || status === "rollback_running";
  }).length;
  const attentionDestinations = destinations.filter((destination) => {
    const latestStatus = destination.latestRun?.status;
    return (
      latestStatus === "failed" ||
      latestStatus === "canceled" ||
      destination.healthStatus === "degraded" ||
      destination.healthStatus === "unhealthy" ||
      destination.healthStatus === "drifted"
    );
  }).length;
  const activeRuns = metrics.queued + metrics.preparing + metrics.running + metrics.verifying + metrics.rollbackRunning;

  return (
    <div className="page-shell container section-block">
      <SectionHeader
        eyebrow="Deployment history"
        title="Track every deployment handoff and runtime state"
        description="Move a release from queued to preflight, bootstrap, verification, success, or rollback while keeping destination health and operator context in one control surface."
      />

      <div className="card-actions">
        <Link href="/deploy" className="button button-primary">
          Open deployment studio
        </Link>
        <Link href="/destinations" className="button button-secondary">
          Manage destinations
        </Link>
        <Link href={`/workspaces/${user.organization.slug}`} className="button button-secondary">
          Back to workspace
        </Link>
      </div>

      <div className="dashboard-metrics workspace-metrics">
        <article className="feature-card">
          <h3>{metrics.total}</h3>
          <p>Total tracked runs</p>
        </article>
        <article className="feature-card">
          <h3>{activeRuns}</h3>
          <p>Queued or active</p>
        </article>
        <article className="feature-card">
          <h3>{metrics.succeeded + metrics.rolledBack}</h3>
          <p>Healthy completions</p>
        </article>
        <article className="feature-card">
          <h3>{metrics.failed + metrics.canceled}</h3>
          <p>Need attention</p>
        </article>
      </div>

      <div className="dashboard-metrics workspace-metrics">
        <article className="feature-card">
          <h3>{destinations.length}</h3>
          <p>Saved destinations</p>
        </article>
        <article className="feature-card">
          <h3>{healthyDestinations}</h3>
          <p>Healthy destinations</p>
        </article>
        <article className="feature-card">
          <h3>{activeDestinations}</h3>
          <p>Actively changing</p>
        </article>
        <article className="feature-card">
          <h3>{attentionDestinations}</h3>
          <p>Need operator follow-up</p>
        </article>
      </div>

      <article className="feature-card banner-card">
        <div>
          <h3>{activeRuns ? `${activeRuns} runs are active across the control plane` : "Queue is clear for the next open release"}</h3>
          <p>
            Keep summaries, log excerpts, and rollback trails on each run so infra, release, and evaluation teammates can hand off execution
            without losing context.
          </p>
        </div>
        <Link href="/deploy" className="button button-secondary">
          Queue another run
        </Link>
      </article>

      <article className="detail-section stack small-gap">
        <div className="card-actions">
          <div>
            <h2>Tracked runs</h2>
            <p>Update state inline or open a single run to drive preflight, verification, and rollback with fuller context.</p>
          </div>
        </div>
        <DeploymentRunsPanel runs={runs} selectedRunId={searchParams?.run ?? null} />
      </article>
    </div>
  );
}
