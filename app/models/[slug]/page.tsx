import Link from "next/link";
import { notFound } from "next/navigation";

import { DeploymentPanel } from "@/components/deployment-panel";
import { ResourceCommunityPanel } from "@/components/resource-community-panel";
import { ScoreBreakdown } from "@/components/score-breakdown";
import { getAverageAuditScore } from "@/lib/data";
import { getModelDeploymentBundleForModel } from "@/lib/deployments";
import { listPublishedDatasets } from "@/lib/dataset-resources";
import { getPublishedModelBySlug, listPublishedModels } from "@/lib/model-resources";
import { listPublishedSkills } from "@/lib/skill-resources";

export const revalidate = 300;

export async function generateStaticParams() {
  const models = await listPublishedModels();

  return models.map((model) => ({ slug: model.slug }));
}

export default async function ModelDetailPage({ params }: { params: { slug: string } }) {
  const model = await getPublishedModelBySlug(params.slug);

  if (!model) {
    notFound();
  }

  const opennessScore = getAverageAuditScore(model);
  const linkedDatasets = await listPublishedDatasets({ slugs: model.datasets });
  const linkedSkills = await listPublishedSkills({ supportedModelSlug: model.slug });
  const deploymentBundle = getModelDeploymentBundleForModel(model, linkedSkills);

  return (
    <div className="page-shell container detail-page">
      <section className="detail-hero">
        <div>
          <span className="eyebrow">{model.opennessTier}</span>
          <h1>{model.name}</h1>
          <p>{model.description}</p>
          <div className="chip-row">
            {model.modalities.map((item) => (
              <span key={item} className="pill">
                {item}
              </span>
            ))}
            {model.tasks.map((item) => (
              <span key={item} className="pill pill-subtle">
                {item}
              </span>
            ))}
          </div>
        </div>

        <aside className="detail-sidebar">
          <div className="score-panel">
            <span>Open model score</span>
            <strong>{opennessScore}</strong>
            <small>{model.organization}</small>
          </div>
          <div className="stat-row compact">
            <div>
              <span>Parameters</span>
              <strong>{model.params}</strong>
            </div>
            <div>
              <span>Context</span>
              <strong>{model.contextWindow}</strong>
            </div>
            <div>
              <span>Downloads</span>
              <strong>{model.downloads}</strong>
            </div>
            <div>
              <span>License</span>
              <strong>{model.license}</strong>
            </div>
          </div>
        </aside>
      </section>

      <section className="detail-layout">
        <div className="detail-main stack">
          {deploymentBundle ? <DeploymentPanel bundle={deploymentBundle} /> : null}

          <article className="detail-section">
            <h2>Audit breakdown</h2>
            <p>
              The page structure treats openness evidence as a top-level surface, which is
              the core product differentiation versus generic model hubs.
            </p>
            <ScoreBreakdown audit={model.audit} />
          </article>

          <article className="detail-section">
            <h2>Why this release stands out</h2>
            <div className="list-grid">
              {model.highlights.map((highlight) => (
                <div key={highlight} className="list-card">
                  {highlight}
                </div>
              ))}
            </div>
          </article>

          <article className="detail-section">
            <h2>Training recipe</h2>
            <div className="stack">
              {model.trainingRecipe.map((stage) => (
                <div key={stage.title} className="timeline-card">
                  <strong>{stage.title}</strong>
                  <p>{stage.summary}</p>
                </div>
              ))}
            </div>
          </article>

          <article className="detail-section">
            <h2>Benchmarks</h2>
            <div className="table-shell">
              <table className="benchmark-table">
                <thead>
                  <tr>
                    <th>Benchmark</th>
                    <th>Metric</th>
                    <th>Split</th>
                    <th>Score</th>
                    <th>Rank</th>
                  </tr>
                </thead>
                <tbody>
                  {model.evaluations.map((item) => (
                    <tr key={`${item.benchmark}-${item.metric}`}>
                      <td>{item.benchmark}</td>
                      <td>{item.metric}</td>
                      <td>{item.split}</td>
                      <td>
                        {item.score}
                        {item.unit}
                      </td>
                      <td>#{item.rank}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>
        </div>

        <aside className="detail-aside stack">
          <ResourceCommunityPanel resourceType="model" resourceSlug={model.slug} resourceName={model.name} />

          <article className="detail-section">
            <h2>Deployment-ready skills</h2>
            <div className="stack small-gap">
              {linkedSkills.length > 0 ? (
                linkedSkills.map((skill) => (
                  <Link key={skill.slug} href={`/skills/${skill.slug}#deploy`} className="list-card linked-card">
                    <strong>{skill.name}</strong>
                    <span>{skill.summary}</span>
                  </Link>
                ))
              ) : (
                <div className="list-card">
                  <strong>No linked deployment workflows yet</strong>
                  <span>Add a skill to standardize evaluation, governance, or release operations around this model.</span>
                </div>
              )}
            </div>
          </article>

          <article className="detail-section">
            <h2>Linked datasets</h2>
            <div className="stack small-gap">
              {linkedDatasets.map((dataset) => (
                <Link key={dataset.slug} href={`/datasets/${dataset.slug}`} className="list-card linked-card">
                  <strong>{dataset.name}</strong>
                  <span>{dataset.summary}</span>
                </Link>
              ))}
            </div>
          </article>

          <article className="detail-section">
            <h2>Governance notes</h2>
            <div className="stack small-gap">
              {model.governance.map((item) => (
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
              {model.artifacts.map((artifact) => (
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
