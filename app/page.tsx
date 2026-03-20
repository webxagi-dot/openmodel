import Link from "next/link";

import { BenchmarkTable } from "@/components/benchmark-table";
import { CollectionCard } from "@/components/collection-card";
import { DatasetCard } from "@/components/dataset-card";
import { DiscussionCard } from "@/components/discussion-card";
import { ModelCard } from "@/components/model-card";
import { OrganizationCard } from "@/components/organization-card";
import { ReportCard } from "@/components/report-card";
import { SectionHeader } from "@/components/section-header";
import { SkillCard } from "@/components/skill-card";
import { getCatalogStatsSnapshot, listOrganizationProfilesSnapshot } from "@/lib/catalog-resources";
import { listPublicCollections, listPublicDiscussionThreads } from "@/lib/community";
import { countPublishedModels, listPublishedModels } from "@/lib/model-resources";
import { listPublishedDatasets } from "@/lib/dataset-resources";
import { listPublishedSkills } from "@/lib/skill-resources";
import { listPublishedReports } from "@/lib/reports";

export const revalidate = 300;

const principles = [
  {
    title: "Strict openness gate",
    description: "Every catalog entry is expected to ship code, weights or runnable logic, training data or fixtures, and clear licensing evidence."
  },
  {
    title: "Audit-first UX",
    description: "Pages surface provenance, reproducibility, governance, manifests, and artifacts before any marketing claim."
  },
  {
    title: "Developer-native building blocks",
    description: "Models, datasets, and skills all become reusable primitives the community can inspect, fork, and improve."
  }
];

const submissionSteps = [
  "Attach training code repository and release tags",
  "Attach full weight manifests and checksums",
  "Attach training data or reproducible data recipe",
  "Attach separate code / data / weight licenses",
  "Attach reproducibility notes, benchmark traces, and reusable skills"
];

export default async function HomePage() {
  const [stats, reports, organizations, collections, discussions, featuredModels, publishedModelCount, featuredDatasets, featuredSkills] = await Promise.all([
    getCatalogStatsSnapshot(),
    listPublishedReports(3),
    listOrganizationProfilesSnapshot(),
    listPublicCollections({ featuredOnly: true, limit: 2 }),
    listPublicDiscussionThreads({ limit: 2 }),
    listPublishedModels({ limit: 3 }),
    countPublishedModels(),
    listPublishedDatasets({ limit: 2 }),
    listPublishedSkills({ limit: 3 })
  ]);

  return (
    <div className="page-shell home-page">
      <section className="hero-section container">
        <div className="hero-grid">
          <div className="hero-copy">
            <span className="eyebrow">Built for developers and the open community</span>
            <h1>Publish models, datasets, and skills that anyone can inspect, reproduce, and build on.</h1>
            <p>
              Open Model Hub exists for builders who believe the future of AI should be transparent,
              collaborative, and accountable. Ship code, training data, weights, licenses, reproducibility evidence,
              and reusable skills so the community can verify, improve, and extend every release.
            </p>
            <div className="hero-actions">
              <Link href="/models" className="button button-primary">
                Explore models
              </Link>
              <Link href="/skills" className="button button-secondary">
                Explore skills
              </Link>
              <Link href="/organizations" className="button button-secondary">
                Explore organizations
              </Link>
            </div>
          </div>

          <div className="hero-panel">
            <div className="metric-grid">
              <div>
                <strong>{publishedModelCount}</strong>
                <span>Verified models</span>
              </div>
              <div>
                <strong>{stats.datasets}</strong>
                <span>Traceable datasets</span>
              </div>
              <div>
                <strong>{stats.skills}</strong>
                <span>Open skills</span>
              </div>
              <div>
                <strong>{reports.length}</strong>
                <span>Published reports</span>
              </div>
            </div>

            <div className="signal-card">
              <span className="eyebrow">Why this matters</span>
              <h2>Open capability should be composable.</h2>
              <p>
                The strongest open ecosystems do not stop at checkpoints. They publish reusable workflows,
                evaluator skills, governance automations, trust artifacts, and community discussions as product primitives.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="container section-block">
        <SectionHeader
          eyebrow="Product principles"
          title="Designed for trust, reproducibility, and community contribution"
          description="The moat comes from treating openness as an operational system instead of a badge on a listing page."
        />
        <div className="feature-grid">
          {principles.map((item) => (
            <article key={item.title} className="feature-card">
              <h3>{item.title}</h3>
              <p>{item.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="container section-block">
        <SectionHeader
          eyebrow="Audit reports"
          title="Turn review work into public trust"
          description="Public reports convert internal reviewer activity into evidence the whole community can inspect and export."
        />
        <div className="catalog-grid">
          {reports.map((report) => (
            <ReportCard key={report.id} report={report} />
          ))}
        </div>
      </section>

      <section className="container section-block">
        <SectionHeader
          eyebrow="Featured releases"
          title="Flagship models"
          description="Seed the product with fully open releases that show why a stricter catalog standard matters."
        />
        <div className="catalog-grid">
          {featuredModels.map((model) => (
            <ModelCard key={model.slug} model={model} />
          ))}
        </div>
      </section>

      <section className="container section-block">
        <SectionHeader
          eyebrow="Skills"
          title="Reusable open workflows for builders and operators"
          description="Skills make the catalog executable: benchmark runners, governance automations, and review workflows that can be forked instead of re-created from scratch."
        />
        <div className="catalog-grid">
          {featuredSkills.map((skill) => (
            <SkillCard key={skill.slug} skill={skill} />
          ))}
        </div>
      </section>

      <section className="container section-block">
        <SectionHeader
          eyebrow="Community"
          title="Curated collections and live implementation discussions"
          description="A durable ecosystem needs public curation and technical debate, not just artifact hosting."
        />
        <div className="catalog-grid two-up">
          {collections.map((collection) => (
            <CollectionCard key={collection.id} collection={collection} />
          ))}
          {discussions.map((thread) => (
            <DiscussionCard key={thread.id} thread={thread} />
          ))}
        </div>
      </section>

      <section className="container section-block">
        <SectionHeader
          eyebrow="Datasets"
          title="Training data with actual provenance"
          description="Data lineage and governance remain visible because open infrastructure is only as trustworthy as the data behind it."
        />
        <div className="catalog-grid two-up">
          {featuredDatasets.map((dataset) => (
            <DatasetCard key={dataset.slug} dataset={dataset} />
          ))}
        </div>
      </section>

      <section className="container section-block">
        <SectionHeader
          eyebrow="Benchmarks"
          title="Compare capability and openness side by side"
          description="Evaluation quality matters, but this product wins by merging scores with procurement-grade openness data and reusable skill workflows."
        />
        <BenchmarkTable />
      </section>

      <section className="container section-block">
        <SectionHeader
          eyebrow="Organizations"
          title="Who is shipping full-stack openness"
          description="Verified organizations create community trust, reusable workflows, and a healthier open supply side."
        />
        <div className="org-grid">
          {organizations.map((organization) => (
            <OrganizationCard key={organization.slug} organization={organization} />
          ))}
        </div>
      </section>

      <section className="container section-block cta-block">
        <div className="cta-card">
          <div>
            <span className="eyebrow">Submission workflow</span>
            <h2>Operationalize openness across releases and workflows</h2>
            <p>
              Product quality comes from the review system. The workflow below turns principles into a scalable trust pipeline.
            </p>
          </div>

          <div className="step-list">
            {submissionSteps.map((step) => (
              <div key={step} className="step-item">
                {step}
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
