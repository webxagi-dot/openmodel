import { ModelExplorer } from "@/components/model-explorer";
import { SectionHeader } from "@/components/section-header";
import { listPublishedModels } from "@/lib/model-resources";

export const revalidate = 300;

export default async function ModelsPage() {
  const models = await listPublishedModels();

  return (
    <div className="page-shell container section-block">
      <SectionHeader
        eyebrow="Catalog"
        title="Models that pass a strict full-openness bar"
        description="Search, filter, and compare fully open releases with the same product-grade rigor you expect from a serious model hub."
      />
      <ModelExplorer models={models} />
    </div>
  );
}
