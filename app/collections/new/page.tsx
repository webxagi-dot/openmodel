import { CollectionEditorForm } from "@/components/collection-editor-form";
import { SectionHeader } from "@/components/section-header";
import { requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function NewCollectionPage() {
  const user = await requireUser();

  return (
    <div className="page-shell container section-block narrow-layout">
      <SectionHeader
        eyebrow="Collections"
        title="Publish a new collection"
        description={`Signed in as ${user.name}. Assemble a reusable stack of open resources and annotate why each item belongs together.`}
      />
      <CollectionEditorForm mode="create" actionPath="/api/collections" />
    </div>
  );
}
