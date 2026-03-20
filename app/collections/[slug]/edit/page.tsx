import { redirect } from "next/navigation";

import { CollectionEditorForm } from "@/components/collection-editor-form";
import { SectionHeader } from "@/components/section-header";
import { requireUser } from "@/lib/auth";
import { getCollectionBySlug } from "@/lib/community";

export const dynamic = "force-dynamic";

export default async function EditCollectionPage({ params }: { params: { slug: string } }) {
  const user = await requireUser();
  const collection = await getCollectionBySlug(params.slug, user.id);

  if (!collection || collection.ownerId !== user.id) {
    redirect("/access-denied");
  }

  return (
    <div className="page-shell container section-block narrow-layout">
      <SectionHeader
        eyebrow="Collections"
        title={`Edit ${collection.title}`}
        description="Update the stack, revise notes, or switch between private drafting and public sharing."
      />
      <CollectionEditorForm
        mode="edit"
        actionPath={`/api/collections/${collection.slug}`}
        initialValue={{
          slug: collection.slug,
          title: collection.title,
          summary: collection.summary,
          description: collection.description || "",
          isPublic: collection.isPublic,
          items: collection.items.map((item) => ({
            resourceType: item.resourceType,
            resourceSlug: item.resourceSlug,
            note: item.note || ""
          }))
        }}
      />
    </div>
  );
}
