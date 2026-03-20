import Link from "next/link";

import { DeploymentStackBlueprintView } from "@/components/deployment-stack-blueprint";
import { SectionHeader } from "@/components/section-header";
import { getCurrentUser, hasPermission } from "@/lib/auth";
import { buildDeploymentDestinationLaunchPlan } from "@/lib/deployment-destination-plans";
import { listOrganizationDeploymentDestinations } from "@/lib/deployment-destinations";
import {
  getDeploymentStackBlueprintForModel,
  getModelDeploymentBundleForModel,
  getSkillDeploymentBundleForSkill
} from "@/lib/deployments";
import { listPublishedModels } from "@/lib/model-resources";
import { listPublishedSkills } from "@/lib/skill-resources";
import { listOrganizationDeploymentRuns, resolveDeploymentRunLaunchSpec } from "@/lib/deployment-runs";

export const dynamic = "force-dynamic";

export default async function DeployPage({
  searchParams
}: {
  searchParams?: { model?: string; modelPreset?: string; skill?: string; skillPreset?: string; destination?: string };
}) {
  const availableModels = await listPublishedModels();
  const user = await getCurrentUser();
  const destinations = user?.organization ? await listOrganizationDeploymentDestinations(user.organization.slug) : [];
  const recentRuns = user?.organization
    ? await listOrganizationDeploymentRuns({
        organizationSlug: user.organization.slug,
        limit: 4
      })
    : [];

  if (!availableModels.length) {
    return (
      <div className="page-shell container section-block single-column narrow-layout">
        <SectionHeader
          eyebrow="Deployment studio"
          title="No published models are ready for deployment yet"
          description="Publish at least one verified model version before generating stack blueprints and tracked deployment runs."
        />
        <div className="notice notice-info">
          The deployment studio becomes available once the catalog has at least one published model resource.
        </div>
      </div>
    );
  }

  const fallbackModel = availableModels[0];
  const selectedModel = availableModels.find((model) => model.slug === searchParams?.model) ?? fallbackModel;
  const compatibleSkills = await listPublishedSkills({ supportedModelSlug: selectedModel.slug });
  const modelBundle = getModelDeploymentBundleForModel(selectedModel, compatibleSkills);

  if (!modelBundle) {
    return null;
  }

  const requestedSkillSlug = searchParams?.skill ?? "";
  const selectedSkill = compatibleSkills.find((skill) => skill.slug === requestedSkillSlug) ?? null;
  const skillBundle = selectedSkill
    ? await getSkillDeploymentBundleForSkill(
        selectedSkill,
        availableModels.filter((model) => selectedSkill.supportedModels.includes(model.slug))
      )
    : null;
  const blueprint = await getDeploymentStackBlueprintForModel({
    model: selectedModel,
    modelPresetId: searchParams?.modelPreset,
    skill: selectedSkill,
    skillPresetId: searchParams?.skillPreset
  });
  const hasExplicitDestinationChoice = Boolean(searchParams && Object.prototype.hasOwnProperty.call(searchParams, "destination"));
  const requestedDestinationId = searchParams?.destination ?? "";
  const selectedDestination = hasExplicitDestinationChoice
    ? destinations.find((destination) => destination.id === requestedDestinationId) ?? null
    : destinations.find((destination) => destination.isPrimary) ?? null;
  const rejectedSkill = Boolean(requestedSkillSlug && !selectedSkill);
  const rejectedDestination = Boolean(requestedDestinationId && !destinations.some((destination) => destination.id === requestedDestinationId));
  const destinationLaunchPlan = blueprint && selectedDestination ? buildDeploymentDestinationLaunchPlan(blueprint, selectedDestination) : null;
  const launchSpec = blueprint
    ? resolveDeploymentRunLaunchSpec({
        blueprint,
        destination: selectedDestination
      })
    : null;
  const canQueueRuns = Boolean(
    user?.organization && hasPermission(user, "workspace.manage", { organizationSlug: user.organization.slug })
  );
  const queueDisabledMessage = !user
    ? "Sign in with a workspace account to save deployment history and destination health."
    : !user.organization
      ? "Join an organization workspace to track deployment runs."
      : !canQueueRuns
        ? "Only workspace admins can queue tracked deployment runs."
        : null;

  return (
    <div className="page-shell container section-block single-column narrow-layout">
      <SectionHeader
        eyebrow="Deployment studio"
        title="Generate a deployable open stack in minutes"
        description="Choose a model runtime, attach a compatible open skill, pick a saved destination, and get the exact commands, preflight checks, target adapters, manifests, Makefile helpers, smoke tests, and tracked deployment history your team can execute together."
      />

      <form action="/deploy" className="detail-section stack small-gap">
        <div className="toolbar toolbar-wide">
          <label className="field">
            <span>Model</span>
            <select name="model" defaultValue={selectedModel.slug}>
              {availableModels.map((model) => (
                <option key={model.slug} value={model.slug}>
                  {model.name}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Model preset</span>
            <select name="modelPreset" defaultValue={blueprint?.model.presetId ?? modelBundle.presets[0]?.id}>
              {modelBundle.presets.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="toolbar toolbar-wide">
          <label className="field">
            <span>Optional skill</span>
            <select name="skill" defaultValue={selectedSkill?.slug ?? ""}>
              <option value="">Model only</option>
              {compatibleSkills.map((skill) => (
                <option key={skill.slug} value={skill.slug}>
                  {skill.name}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Skill preset</span>
            <select
              name="skillPreset"
              defaultValue={blueprint?.skill?.presetId ?? skillBundle?.presets[0]?.id ?? ""}
              disabled={!skillBundle}
            >
              {!skillBundle ? <option value="">Choose a skill first</option> : null}
              {skillBundle?.presets.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {destinations.length ? (
          <div className="toolbar toolbar-wide">
            <label className="field field-full">
              <span>Saved destination</span>
              <select name="destination" defaultValue={selectedDestination?.id ?? ""}>
                <option value="">Use generic adapters only</option>
                {destinations.map((destination) => (
                  <option key={destination.id} value={destination.id}>
                    {destination.name} · {destination.host} · {destination.environment || destination.kind}
                  </option>
                ))}
              </select>
            </label>
          </div>
        ) : user?.organization ? (
          <div className="notice notice-info">
            No saved deployment destinations yet. <Link href="/destinations">Create one</Link> to generate host-specific launch commands.
          </div>
        ) : null}

        {selectedDestination ? (
          <div className="notice notice-info">
            <strong>{selectedDestination.name}</strong> · {selectedDestination.healthStatus.replaceAll("_", " ")}
            {selectedDestination.currentReleaseTitle ? ` · Live: ${selectedDestination.currentReleaseTitle}` : " · No healthy release recorded yet"}
            {selectedDestination.latestRun ? ` · Latest run: ${selectedDestination.latestRun.status.replaceAll("_", " ")}` : ""}
          </div>
        ) : null}

        <div className="card-actions">
          <button type="submit" className="button button-primary">
            Generate blueprint
          </button>
          <Link href={`/models/${selectedModel.slug}#deploy`} className="button button-secondary">
            Model deploy guide
          </Link>
          {selectedSkill ? (
            <Link href={`/skills/${selectedSkill.slug}#deploy`} className="button button-secondary">
              Skill deploy guide
            </Link>
          ) : null}
          {user?.organization ? (
            <>
              <Link href="/destinations" className="button button-secondary">
                Manage destinations
              </Link>
              <Link href="/deployments" className="button button-secondary">
                Deployment history
              </Link>
            </>
          ) : null}
        </div>

        <p className="form-help">
          The skill list is filtered to workflows that explicitly support the selected model, and saved destinations can personalize remote handoff commands for your team.
        </p>
      </form>

      {recentRuns.length ? (
        <article className="detail-section stack small-gap">
          <div className="card-actions">
            <div>
              <h2>Recent deployment activity</h2>
              <p>Use tracked runs to keep release, infra, and evaluation teams aligned on what is live, queued, or needs attention.</p>
            </div>
            <Link href="/deployments" className="button button-secondary">
              Open full history
            </Link>
          </div>
          <div className="catalog-grid">
            {recentRuns.map((run) => (
              <Link key={run.id} href={`/deployments/${run.id}`} className="catalog-card stack small-gap linked-card">
                <div className="card-topline">
                  <span className={`status status-${run.status}`}>{run.status.replaceAll("_", " ")}</span>
                  <span className="muted">{run.adapterLabel}</span>
                </div>
                <div className="card-heading">
                  <div>
                    <h3>{run.title}</h3>
                    <p>{run.destination?.name ?? run.destinationSnapshot?.name ?? "Generic adapter"}</p>
                  </div>
                </div>
                <p className="card-summary">{run.summary || "No operator summary yet."}</p>
              </Link>
            ))}
          </div>
        </article>
      ) : null}

      {rejectedSkill ? (
        <div className="notice notice-info">
          The requested skill does not declare compatibility with <strong>{selectedModel.name}</strong>, so the studio fell back to a model-only blueprint.
        </div>
      ) : null}

      {rejectedDestination ? (
        <div className="notice notice-info">
          The requested destination is not available to your current organization, so the studio fell back to generic target adapters.
        </div>
      ) : null}

      {blueprint ? (
        <DeploymentStackBlueprintView
          blueprint={blueprint}
          destinationLaunchPlan={destinationLaunchPlan}
          queueConfig={
            launchSpec
              ? {
                  canQueue: canQueueRuns,
                  disabledMessage: queueDisabledMessage,
                  queuePayload: {
                    modelSlug: blueprint.model.slug,
                    modelPresetId: blueprint.model.presetId,
                    skillSlug: blueprint.skill?.slug ?? null,
                    skillPresetId: blueprint.skill?.presetId ?? null,
                    destinationId: selectedDestination?.id ?? null
                  },
                  adapterLabel: launchSpec.adapterLabel,
                  launchCommand: launchSpec.launchCommand,
                  summary: launchSpec.summary,
                  destinationName: selectedDestination?.name ?? null,
                  latestRun: selectedDestination?.latestRun
                    ? {
                        id: selectedDestination.latestRun.id,
                        title: selectedDestination.latestRun.title,
                        status: selectedDestination.latestRun.status,
                        updatedAt: selectedDestination.latestRun.updatedAt
                      }
                    : null
                }
              : null
          }
        />
      ) : null}
    </div>
  );
}
