import { DatasetCard } from "@/components/dataset-card";
import { SectionHeader } from "@/components/section-header";
import { listPublishedDatasets } from "@/lib/dataset-resources";

export const revalidate = 300;

export default async function DatasetsPage() {
  const datasets = await listPublishedDatasets();
  return (
    <div className="page-shell container section-block">
      <SectionHeader
        eyebrow="Data layer"
        title="Datasets are first-class catalog objects"
        description="Trace lineage, governance, and documentation with the same visibility as weights, benchmarks, and public trust reports."
      />
      {datasets.length > 0 ? (
        <div className="catalog-grid">
          {datasets.map((dataset) => (
            <DatasetCard key={dataset.slug} dataset={dataset} />
          ))}
        </div>
      ) : (
        <div className="notice notice-info">No published datasets are available yet.</div>
      )}
    </div>
  );
}
