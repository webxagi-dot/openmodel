import Link from "next/link";
import { notFound } from "next/navigation";

import { DeploymentPanel } from "@/components/deployment-panel";
import { ResourceCommunityPanel } from "@/components/resource-community-panel";
import { ScoreBreakdown } from "@/components/score-breakdown";
import { listPublishedDatasets } from "@/lib/dataset-resources";
import { getSkillDeploymentBundleForSkill } from "@/lib/deployments";
import { getAverageSkillScore } from "@/lib/data";
import { listPublishedModels } from "@/lib/model-resources";
import {
  getPublishedSkillBySlug,
  getPublishedSkillManifest,
  getPublishedSkillPackage,
  listPublishedSkills
} from "@/lib/skill-resources";

export const revalidate = 300;

export async function generateStaticParams() {
  const skills = await listPublishedSkills();

  return skills.map((skill) => ({ slug: skill.slug }));
}

export default async function SkillDetailPage({ params }: { params: { slug: string } }) {
  const skill = await getPublishedSkillBySlug(params.slug);

  if (!skill) {
    notFound();
  }

  const opennessScore = getAverageSkillScore(skill);
  const [linkedModels, linkedDatasets, skillPackage, manifest] = await Promise.all([
    listPublishedModels({ slugs: skill.supportedModels }),
    listPublishedDatasets({ slugs: skill.relatedDatasets }),
    getPublishedSkillPackage(skill.slug),
    getPublishedSkillManifest(skill.slug)
  ]);
  const organizationHref = skill.organizationSlug ? `/organizations/${skill.organizationSlug}` : null;
  const deploymentBundle = await getSkillDeploymentBundleForSkill(skill, linkedModels);

  if (!skillPackage || !manifest) {
    notFound();
  }

  return (
    <div className="page-shell container detail-page">
      <section className="detail-hero">
        <div>
          <span className="eyebrow">{skill.opennessTier}</span>
          <h1>{skill.name}</h1>
          <p>{skill.description}</p>
          <div className="chip-row">
            {skill.categories.map((item) => (
              <span key={item} className="pill">
                {item}
              </span>
            ))}
            {skill.runtimes.map((item) => (
              <span key={item} className="pill pill-subtle">
                {item}
              </span>
            ))}
          </div>
        </div>

        <aside className="detail-sidebar">
          <div className="score-panel">
            <span>Open skill score</span>
            <strong>{opennessScore}</strong>
            <small>
              {organizationHref ? (
                <Link href={organizationHref}>{skill.organization}</Link>
              ) : (
                skill.organization
              )}
            </small>
          </div>
          <div className="stat-row compact">
            <div>
              <span>Installs</span>
              <strong>{skill.installs}</strong>
            </div>
            <div>
              <span>Models</span>
              <strong>{skill.supportedModels.length}</strong>
            </div>
            <div>
              <span>Version</span>
              <strong>{skillPackage.latestVersion}</strong>
            </div>
            <div>
              <span>License</span>
              <strong>{skill.license}</strong>
            </div>
          </div>
        </aside>
      </section>

      <section className="detail-layout">
        <div className="detail-main stack">
          {deploymentBundle ? <DeploymentPanel bundle={deploymentBundle} /> : null}

          <article className="detail-section">
            <h2>Openness audit</h2>
            <p>
              Skills are treated as inspectable product primitives with source, specs, example runs, and reproducibility traces — not just prompts pasted into a README.
            </p>
            <ScoreBreakdown audit={skill.audit} />
          </article>

          <article className="detail-section">
            <h2>Capabilities</h2>
            <div className="list-grid">
              {skill.capabilities.map((capability) => (
                <div key={capability} className="list-card">
                  {capability}
                </div>
              ))}
            </div>
          </article>

          <article className="detail-section">
            <h2>Registry package contract</h2>
            <p>
              Open skills ship with package metadata, a stable entrypoint, and explicit input-output contracts so teams can run them locally or wire them into CI.
            </p>
            <div className="list-grid two-column-list-grid">
              {skillPackage.inputs.map((input) => (
                <div key={input.name} className="list-card">
                  <strong>{input.name}</strong>
                  <span>{input.type}</span>
                  <span>{input.required ? "Required input" : "Optional input"}</span>
                  <span>{input.description}</span>
                </div>
              ))}
              {skillPackage.outputs.map((output) => (
                <div key={output.name} className="list-card">
                  <strong>{output.name}</strong>
                  <span>{output.type}</span>
                  <span>{output.required ? "Required output" : "Optional output"}</span>
                  <span>{output.description}</span>
                </div>
              ))}
            </div>
          </article>

          <article className="detail-section">
            <h2>Quickstart</h2>
            <div className="stack small-gap">
              {skill.quickstart.map((command) => (
                <div key={command} className="list-card code-card">
                  <code>{command}</code>
                </div>
              ))}
            </div>
          </article>

          <article className="detail-section">
            <h2>Example runs</h2>
            <div className="stack">
              {skill.examples.map((example) => (
                <div key={example.title} className="timeline-card">
                  <strong>{example.title}</strong>
                  <p>{example.scenario}</p>
                  <div className="list-card code-card compact-code-card">
                    <code>{example.command}</code>
                  </div>
                  <p>{example.outcome}</p>
                </div>
              ))}
            </div>
          </article>
        </div>

        <aside className="detail-aside stack">
          <ResourceCommunityPanel resourceType="skill" resourceSlug={skill.slug} resourceName={skill.name} />

          <article className="detail-section">
            <h2>Package metadata</h2>
            <div className="stack small-gap">
              <div className="list-card">
                <strong>{skillPackage.packageName}</strong>
                <span>Entrypoint: {skillPackage.entrypoint}</span>
                <span>Manifest: {skillPackage.manifestPath}</span>
              </div>
              <div className="card-actions">
                <a href={skillPackage.repositoryUrl} target="_blank" rel="noreferrer" className="button button-secondary">
                  Repository
                </a>
                <Link href={`/api/skills/${skill.slug}/manifest`} className="button button-secondary">
                  Manifest JSON
                </Link>
                <Link href={`/api/skills/${skill.slug}`} className="button button-secondary">
                  Skill API
                </Link>
              </div>
            </div>
          </article>

          <article className="detail-section">
            <h2>Release history</h2>
            <div className="stack small-gap">
              {manifest.releases.map((release) => (
                <div key={release.version} className="list-card">
                  <strong>{release.version}</strong>
                  <span>Published {release.publishedAt}</span>
                  <span>{release.changelog}</span>
                  <span>{release.compatibility.join(" · ")}</span>
                </div>
              ))}
            </div>
          </article>

          <article className="detail-section">
            <h2>Compatible models</h2>
            <div className="stack small-gap">
              {linkedModels.map((model) => (
                <Link key={model.slug} href={`/models/${model.slug}`} className="list-card linked-card">
                  <strong>{model.name}</strong>
                  <span>{model.summary}</span>
                </Link>
              ))}
            </div>
          </article>

          <article className="detail-section">
            <h2>Related datasets</h2>
            <div className="stack small-gap">
              {linkedDatasets.length > 0 ? (
                linkedDatasets.map((dataset) => (
                  <Link key={dataset.slug} href={`/datasets/${dataset.slug}`} className="list-card linked-card">
                    <strong>{dataset.name}</strong>
                    <span>{dataset.summary}</span>
                  </Link>
                ))
              ) : (
                <div className="list-card">
                  <strong>No linked datasets</strong>
                  <span>This skill is model- or workflow-centric.</span>
                </div>
              )}
            </div>
          </article>

          <article className="detail-section">
            <h2>Governance notes</h2>
            <div className="stack small-gap">
              {skill.governance.map((item) => (
                <div key={item.label} className="list-card">
                  <strong>{item.label}</strong>
                  <span>{item.value}</span>
                </div>
              ))}
            </div>
          </article>

          <article className="detail-section">
            <h2>Artifacts</h2>
            <div className="stack small-gap">
              {skill.artifacts.map((artifact) => (
                <div key={artifact.name} className="list-card">
                  <strong>{artifact.name}</strong>
                  <span>
                    {artifact.type} · {artifact.size}
                  </span>
                  <span>{artifact.description}</span>
                </div>
              ))}
            </div>
          </article>
        </aside>
      </section>
    </div>
  );
}
