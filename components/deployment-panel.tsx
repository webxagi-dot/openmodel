import Link from "next/link";

import { DeploymentBundle } from "@/lib/deployments";

function getSectionTitle(kind: DeploymentBundle["kind"]) {
  return kind === "model" ? "Deploy fast" : "Run and deploy fast";
}

function getRecommendedPreset(bundle: DeploymentBundle) {
  return bundle.presets.find((preset) => preset.recommended) ?? bundle.presets[0];
}

export function DeploymentPanel({ bundle }: { bundle: DeploymentBundle }) {
  const recommendedPreset = getRecommendedPreset(bundle);

  return (
    <article id="deploy" className="detail-section stack small-gap">
      <h2>{getSectionTitle(bundle.kind)}</h2>
      <p>{bundle.summary}</p>

      <div className="list-card">
        <strong>Recommended path</strong>
        <span>
          {recommendedPreset.label} · {recommendedPreset.runtime}
        </span>
        <span>{recommendedPreset.summary}</span>
      </div>

      <div className="stack">
        {bundle.presets.map((preset) => (
          <div key={preset.id} className="timeline-card stack small-gap">
            <div className="card-topline">
              <span className={`pill ${preset.recommended ? "pill-strong" : "pill-subtle"}`}>{preset.label}</span>
              <span className="muted">{preset.runtime}</span>
            </div>
            <p>{preset.summary}</p>
            <div className="list-grid two-column-list-grid">
              <div className="list-card">
                <strong>Use case</strong>
                <span>{preset.useCase}</span>
              </div>
              <div className="list-card">
                <strong>Infrastructure</strong>
                <span>{preset.infrastructure}</span>
              </div>
            </div>

            {preset.ports.length ? (
              <div className="chip-row">
                {preset.ports.map((port) => (
                  <span key={port} className="pill pill-subtle">
                    {port}
                  </span>
                ))}
              </div>
            ) : null}

            {preset.env.length ? (
              <div className="list-grid two-column-list-grid">
                {preset.env.map((envVar) => (
                  <div key={envVar.key} className="list-card">
                    <strong>{envVar.key}</strong>
                    <span>{envVar.value}</span>
                    <span>{envVar.description}</span>
                  </div>
                ))}
              </div>
            ) : null}

            <div className="stack small-gap">
              {preset.commands.map((command) => (
                <div key={command} className="list-card code-card compact-code-card">
                  <code>{command}</code>
                </div>
              ))}
            </div>

            {preset.manifest ? (
              <div className="stack small-gap">
                <strong>{preset.manifestLabel || "Manifest"}</strong>
                <div className="list-card code-card compact-code-card">
                  <code>{preset.manifest}</code>
                </div>
              </div>
            ) : null}

            <div className="list-grid two-column-list-grid">
              <div className="list-card">
                <strong>Healthcheck</strong>
                <span>{preset.healthcheck}</span>
              </div>
              <div className="list-card code-card compact-code-card">
                <strong>Verify</strong>
                <code>{preset.verifyCommand}</code>
              </div>
            </div>

            <div className="stack small-gap">
              {preset.notes.map((note) => (
                <div key={note} className="list-card">
                  <span>{note}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="card-actions">
        <Link href={bundle.studioHref} className="button button-primary">
          Deployment studio
        </Link>
        <Link href={bundle.apiPath} className="button button-secondary">
          Deployment JSON
        </Link>
      </div>

      {bundle.relatedLinks.length ? (
        <div className="stack small-gap">
          <strong>{bundle.kind === "model" ? "Compatible skills" : "Good target resources"}</strong>
          {bundle.relatedLinks.map((link) => (
            <Link key={link.href} href={link.href} className="list-card linked-card">
              <strong>{link.label}</strong>
              <span>{link.description}</span>
            </Link>
          ))}
        </div>
      ) : null}
    </article>
  );
}
