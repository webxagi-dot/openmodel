import Link from "next/link";
import { notFound } from "next/navigation";

import { DatasetCard } from "@/components/dataset-card";
import { ModelCard } from "@/components/model-card";
import { ResourceCommunityPanel } from "@/components/resource-community-panel";
import { SkillCard } from "@/components/skill-card";
import { getOrganizationCatalogSnapshot, listOrganizationProfilesSnapshot } from "@/lib/catalog-resources";

export const revalidate = 300;

export async function generateStaticParams() {
  const organizations = await listOrganizationProfilesSnapshot();

  return organizations.map((organization) => ({ slug: organization.slug }));
}

export default async function OrganizationDetailPage({ params }: { params: { slug: string } }) {
  const catalog = await getOrganizationCatalogSnapshot(params.slug);

  if (!catalog) {
    notFound();
  }

  const { organization, profile, models, datasets, skills, ecosystemScore } = catalog;
  const websiteLabel = profile.website.startsWith("mailto:") ? "Contact" : "Website";

  return (
    <div className="page-shell container detail-page">
      <section className="detail-hero">
        <div>
          <span className="eyebrow">Organization</span>
          <h1>{organization.name}</h1>
          <p>{profile.mission}</p>
          <div className="chip-row">
            <span className="pill">{organization.focus}</span>
            {profile.regions.map((region) => (
              <span key={region} className="pill pill-subtle">
                {region}
              </span>
            ))}
          </div>
          <div className="chip-row">
            {profile.website ? (
              <a href={profile.website} target="_blank" rel="noreferrer" className="button button-secondary">
                {websiteLabel}
              </a>
            ) : null}
            <Link href={`/api/organizations/${organization.slug}`} className="button button-secondary">
              View API payload
            </Link>
            <Link href={`/api/catalog?organization=${organization.slug}`} className="button button-secondary">
              Filter catalog API
            </Link>
          </div>
        </div>

        <aside className="detail-sidebar">
          <div className="score-panel">
            <span>Ecosystem score</span>
            <strong>{ecosystemScore}</strong>
            <small>{organization.summary}</small>
          </div>
          <div className="stat-row compact">
            <div>
              <span>Models</span>
              <strong>{models.length}</strong>
            </div>
            <div>
              <span>Datasets</span>
              <strong>{datasets.length}</strong>
            </div>
            <div>
              <span>Skills</span>
              <strong>{skills.length}</strong>
            </div>
            <div>
              <span>Maintainers</span>
              <strong>{profile.maintainers}</strong>
            </div>
          </div>
        </aside>
      </section>

      <section className="detail-layout">
        <div className="detail-main stack">
          <article className="detail-section">
            <h2>Community operating model</h2>
            <p>{profile.community}</p>
            <div className="list-grid">
              <div className="list-card">
                <strong>Founded</strong>
                <span>{profile.founded}</span>
              </div>
              <div className="list-card">
                <strong>Public focus</strong>
                <span>{organization.focus}</span>
              </div>
              <div className="list-card">
                <strong>Verified footprint</strong>
                <span>
                  {models.length} models · {datasets.length} datasets · {skills.length} skills
                </span>
              </div>
            </div>
          </article>

          <article className="detail-section">
            <h2>Published models</h2>
            <div className="catalog-grid two-up">
              {models.length > 0 ? (
                models.map((model) => <ModelCard key={model.slug} model={model} />)
              ) : (
                <div className="list-card">
                  <strong>No public models yet</strong>
                  <span>This organization has not published a fully open model release yet.</span>
                </div>
              )}
            </div>
          </article>

          <article className="detail-section">
            <h2>Published skills</h2>
            <div className="catalog-grid two-up">
              {skills.length > 0 ? (
                skills.map((skill) => <SkillCard key={skill.slug} skill={skill} />)
              ) : (
                <div className="list-card">
                  <strong>No public skills yet</strong>
                  <span>This organization has not published an open skill package.</span>
                </div>
              )}
            </div>
          </article>

          <article className="detail-section">
            <h2>Published datasets</h2>
            <div className="catalog-grid two-up">
              {datasets.length > 0 ? (
                datasets.map((dataset) => <DatasetCard key={dataset.slug} dataset={dataset} />)
              ) : (
                <div className="list-card">
                  <strong>No public datasets yet</strong>
                  <span>This organization has not published a traceable dataset release yet.</span>
                </div>
              )}
            </div>
          </article>
        </div>

        <aside className="detail-aside stack">
          <ResourceCommunityPanel resourceType="organization" resourceSlug={organization.slug} resourceName={organization.name} />

          <article className="detail-section">
            <h2>Public APIs</h2>
            <div className="stack small-gap">
              <Link href="/api/catalog" className="list-card linked-card">
                <strong>/api/catalog</strong>
                <span>Unified product feed for models, datasets, skills, organizations, and benchmarks.</span>
              </Link>
              <Link href={`/api/organizations/${organization.slug}`} className="list-card linked-card">
                <strong>{`/api/organizations/${organization.slug}`}</strong>
                <span>Organization profile, ecosystem score, and linked catalog objects.</span>
              </Link>
              <Link href={`/api/catalog?organization=${organization.slug}&type=skills`} className="list-card linked-card">
                <strong>{`/api/catalog?organization=${organization.slug}&type=skills`}</strong>
                <span>Filter catalog data to the organization&apos;s open skills.</span>
              </Link>
            </div>
          </article>

          <article className="detail-section">
            <h2>Why developers follow this org</h2>
            <div className="stack small-gap">
              <div className="list-card">
                <strong>Reusable artifacts</strong>
                <span>Releases ship code, manifests, and reproducibility traces that teams can fork locally.</span>
              </div>
              <div className="list-card">
                <strong>Community process</strong>
                <span>{profile.community}</span>
              </div>
              <div className="list-card">
                <strong>Coverage</strong>
                <span>{profile.regions.join(" · ")}</span>
              </div>
            </div>
          </article>
        </aside>
      </section>
    </div>
  );
}
