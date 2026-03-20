import Link from "next/link";

import { DeploymentRunQueueCard } from "@/components/deployment-run-queue-card";
import { getDeploymentStackQuickstartCommands } from "@/lib/deployment-exports";
import { type DeploymentDestinationLaunchPlan } from "@/lib/deployment-destination-plans";
import { type DeploymentStackBlueprint } from "@/lib/deployments";

export function DeploymentStackBlueprintView({
  blueprint,
  destinationLaunchPlan,
  queueConfig
}: {
  blueprint: DeploymentStackBlueprint;
  destinationLaunchPlan?: DeploymentDestinationLaunchPlan | null;
  queueConfig?: {
    canQueue: boolean;
    disabledMessage?: string | null;
    queuePayload: {
      modelSlug: string;
      modelPresetId: string;
      skillSlug?: string | null;
      skillPresetId?: string | null;
      destinationId?: string | null;
    };
    adapterLabel: string;
    launchCommand: string;
    summary: string;
    destinationName?: string | null;
    latestRun?: {
      id: string;
      title: string;
      status: string;
      updatedAt: string;
    } | null;
  } | null;
}) {
  const quickstartCommands = getDeploymentStackQuickstartCommands(blueprint);

  return (
    <section className="detail-section stack small-gap">
      <div className="card-topline">
        <span className="pill pill-strong">Stack blueprint</span>
        <span className="muted">Endpoint {blueprint.endpointBase}</span>
      </div>

      <div>
        <h2>{blueprint.title}</h2>
        <p>{blueprint.summary}</p>
      </div>

      <div className="list-grid two-column-list-grid">
        <Link href={blueprint.model.href} className="list-card linked-card">
          <strong>{blueprint.model.title}</strong>
          <span>
            {blueprint.model.presetLabel} · {blueprint.model.runtime}
          </span>
        </Link>
        {blueprint.skill ? (
          <Link href={blueprint.skill.href} className="list-card linked-card">
            <strong>{blueprint.skill.title}</strong>
            <span>
              {blueprint.skill.presetLabel} · {blueprint.skill.runtime}
            </span>
          </Link>
        ) : (
          <div className="list-card">
            <strong>No skill attached</strong>
            <span>Use the model-only blueprint when you want the fastest runtime bring-up path.</span>
          </div>
        )}
      </div>

      {queueConfig ? <DeploymentRunQueueCard {...queueConfig} /> : null}

      {destinationLaunchPlan ? (
        <article className="stack small-gap">
          <h3>Saved destination launch</h3>
          <div className="notice notice-info">
            {destinationLaunchPlan.destination.name} · {destinationLaunchPlan.adapterLabel} · {destinationLaunchPlan.destination.host}:
            {destinationLaunchPlan.destination.sshPort}
          </div>
          <div className="list-card">
            <strong>{destinationLaunchPlan.summary}</strong>
          </div>
          <div className="list-card code-card compact-code-card">
            <code>{destinationLaunchPlan.command}</code>
          </div>
          {destinationLaunchPlan.notes.map((note) => (
            <div key={note} className="list-card">
              <span>{note}</span>
            </div>
          ))}
        </article>
      ) : null}

      <article className="stack small-gap">
        <h3>Target adapters</h3>
        <p className="muted">
          Use the same verified stack across local shell bring-up, remote SSH handoff, and Linux service installation
          without rewriting commands by hand.
        </p>
        {blueprint.targetAdapters.map((adapter) => (
          <div key={adapter.id} className="timeline-card stack small-gap">
            <div className="card-topline">
              <span className={`pill ${adapter.recommended ? "pill-strong" : "pill-subtle"}`}>
                {adapter.recommended ? "Recommended" : "Adapter"}
              </span>
              <span className="muted">{adapter.label}</span>
            </div>
            <div className="list-card">
              <strong>{adapter.summary}</strong>
            </div>
            <div className="list-card code-card compact-code-card">
              <code>{adapter.launchCommand}</code>
            </div>
            <div className="list-card">
              <span>Files: {adapter.manifests.join(", ")}</span>
            </div>
            {adapter.notes.map((note) => (
              <div key={note} className="list-card">
                <span>{note}</span>
              </div>
            ))}
          </div>
        ))}
      </article>

      <article className="stack small-gap">
        <h3>Bundle quickstart</h3>
        <p className="muted">
          Download the tar bundle, extract it locally, and use the generated helpers instead of rebuilding the
          deployment steps by hand.
        </p>
        {quickstartCommands.map((command) => (
          <div key={command} className="list-card code-card compact-code-card">
            <code>{command}</code>
          </div>
        ))}
      </article>

      <article className="stack small-gap">
        <h3>Preflight</h3>
        <div className="notice notice-info">
          Required checks should pass before bootstrap. Recommended checks help catch slow deployment failures early.
        </div>
        {blueprint.preflightChecks.map((check) => (
          <div key={check.id} className="timeline-card stack small-gap">
            <div className="card-topline">
              <span className={`pill ${check.severity === "required" ? "pill-strong" : "pill-subtle"}`}>
                {check.severity}
              </span>
              <span className="muted">{check.label}</span>
            </div>
            <div className="list-card">
              <span>{check.expectation}</span>
            </div>
            <div className="list-card code-card compact-code-card">
              <code>{check.command}</code>
            </div>
          </div>
        ))}
      </article>

      <article className="stack small-gap">
        <h3>Environment</h3>
        <div className="list-grid two-column-list-grid">
          {blueprint.env.map((envVar) => (
            <div key={envVar.key} className="list-card">
              <strong>{envVar.key}</strong>
              <span>{envVar.value}</span>
              <span>{envVar.description}</span>
            </div>
          ))}
        </div>
      </article>

      <article className="stack small-gap">
        <h3>Launch sequence</h3>
        {blueprint.commands.map((command) => (
          <div key={command} className="list-card code-card compact-code-card">
            <code>{command}</code>
          </div>
        ))}
      </article>

      <article className="stack small-gap">
        <h3>Healthchecks</h3>
        {blueprint.healthchecks.map((healthcheck) => (
          <div key={healthcheck} className="list-card code-card compact-code-card">
            <code>{healthcheck}</code>
          </div>
        ))}
      </article>

      <article className="stack small-gap">
        <h3>Verification</h3>
        {blueprint.verifyCommands.map((command) => (
          <div key={command} className="list-card code-card compact-code-card">
            <code>{command}</code>
          </div>
        ))}
      </article>

      <article className="stack small-gap">
        <h3>Generated files</h3>
        {blueprint.manifests.map((manifest) => (
          <div key={manifest.path} className="timeline-card stack small-gap">
            <div className="card-topline">
              <span className="pill pill-subtle">{manifest.label}</span>
              <span className="muted">{manifest.path}</span>
            </div>
            <div className="list-card code-card compact-code-card">
              <code>{manifest.content}</code>
            </div>
          </div>
        ))}
      </article>

      <article className="stack small-gap">
        <h3>Operator notes</h3>
        {blueprint.notes.map((note) => (
          <div key={note} className="list-card">
            <span>{note}</span>
          </div>
        ))}
      </article>

      <div className="card-actions">
        <Link href={`${blueprint.apiPath}&format=tar`} className="button button-primary">
          Download bundle
        </Link>
        <Link href={`${blueprint.apiPath}&format=markdown`} className="button button-secondary">
          Export runbook
        </Link>
        <Link href={`${blueprint.apiPath}&format=manifest`} className="button button-secondary">
          Export manifest
        </Link>
        <Link href={blueprint.apiPath} className="button button-secondary">
          Stack JSON
        </Link>
      </div>
    </section>
  );
}
