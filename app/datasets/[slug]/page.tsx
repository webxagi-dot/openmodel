import { notFound } from "next/navigation";

import { ResourceCommunityPanel } from "@/components/resource-community-panel";
import { getPublishedDatasetBySlug, listPublishedDatasets } from "@/lib/dataset-resources";

export const revalidate = 300;

export async function generateStaticParams() {
  const datasets = await listPublishedDatasets();

  return datasets.map((dataset) => ({ slug: dataset.slug }));
}

export default async function DatasetDetailPage({ params }: { params: { slug: string } }) {
  const dataset = await getPublishedDatasetBySlug(params.slug);

  if (!dataset) {
    notFound();
  }

  return (
    <div className="page-shell container detail-page narrow-layout">
      <section className="detail-hero single-column">
        <div>
          <span className="eyebrow">Dataset</span>
          <h1>{dataset.name}</h1>
          <p>{dataset.description}</p>
        </div>

        <div className="stat-row compact">
          <div>
            <span>Scale</span>
            <strong>{dataset.size}</strong>
          </div>
          <div>
            <span>License</span>
            <strong>{dataset.license}</strong>
          </div>
          <div>
            <span>Docs score</span>
            <strong>{dataset.documentationScore}</strong>
          </div>
        </div>
      </section>

      <section className="detail-layout">
        <div className="detail-main stack">
          <article className="detail-section">
            <h2>Modalities and domains</h2>
            <div className="chip-row">
              {dataset.modalities.map((item) => (
                <span key={item} className="pill">
                  {item}
                </span>
              ))}
              {dataset.domains.map((item) => (
                <span key={item} className="pill pill-subtle">
                  {item}
                </span>
              ))}
            </div>
          </article>

          <article className="detail-section">
            <h2>Provenance policy</h2>
            <p>{dataset.provenance}</p>
          </article>

          <article className="detail-section">
            <h2>Governance</h2>
            <div className="list-grid">
              {dataset.governance.map((item) => (
                <div key={item.label} className="list-card">
                  <strong>{item.label}</strong>
                  <span>{item.value}</span>
                </div>
              ))}
            </div>
          </article>
        </div>

        <aside className="detail-aside stack">
          <ResourceCommunityPanel resourceType="dataset" resourceSlug={dataset.slug} resourceName={dataset.name} />
        </aside>
      </section>
    </div>
  );
}
