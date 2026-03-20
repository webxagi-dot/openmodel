import { OrganizationExplorer } from "@/components/organization-explorer";
import { SectionHeader } from "@/components/section-header";
import { listOrganizationProfilesSnapshot } from "@/lib/catalog-resources";

export const revalidate = 300;

export default async function OrganizationsPage() {
  const organizations = await listOrganizationProfilesSnapshot();

  return (
    <div className="page-shell container section-block">
      <SectionHeader
        eyebrow="Organizations"
        title="Developer-first teams shipping fully open AI infrastructure"
        description="Browse the public organizations behind models, datasets, and skills with visible missions, community practices, and reusable open tooling."
      />
      <OrganizationExplorer organizations={organizations} />
    </div>
  );
}
