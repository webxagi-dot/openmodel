import Link from "next/link";

import { SubmissionForm } from "@/components/submission-form";
import { SectionHeader } from "@/components/section-header";
import { getCurrentUser, getDefaultRouteForUser } from "@/lib/auth";

const workflow = [
  {
    title: "1. Release intake",
    description: "Collect model cards, dataset cards, skill manifests, artifact manifests, repository tags, and license bundles."
  },
  {
    title: "2. Automated checks",
    description: "Validate links, artifact integrity, manifest schema, license separation, and basic reproducibility metadata."
  },
  {
    title: "3. Human review",
    description: "Review whether the claimed code, data, weights, or skill package assets are truly sufficient to reproduce the release."
  },
  {
    title: "4. Audit report",
    description: "Publish a structured openness report with evidence links and a per-dimension score."
  }
];

export default async function SubmitPage() {
  const user = await getCurrentUser();
  const organization = user?.role === "org_admin" ? user.organization : null;
  const canSubmit = Boolean(user && organization);

  return (
    <div className="page-shell container section-block">
      <SectionHeader
        eyebrow="Workflow"
        title="Submission is now backed by a real review queue"
        description="Teams can now submit models, datasets, and skills into a live review surface where evidence, artifacts, and reviewer actions stay connected."
      />

      <div className="feature-grid">
        {workflow.map((item) => (
          <article key={item.title} className="feature-card">
            <h3>{item.title}</h3>
            <p>{item.description}</p>
          </article>
        ))}
      </div>

      <div className="feature-card banner-card">
        <div>
          <h3>Reviewer queue is live</h3>
          <p>
            New submissions are persisted into the local review database and surfaced in the dashboard immediately.
          </p>
        </div>
        <Link href="/dashboard" className="button button-secondary">
          Open dashboard
        </Link>
      </div>

      {!user ? (
        <article className="feature-card banner-card">
          <div>
            <h3>Sign in to submit a release</h3>
            <p>
              Submission access is now tied to organization workspaces so new releases stay attributable
              to a verified team.
            </p>
          </div>
          <Link href="/login" className="button button-primary">
            Sign in
          </Link>
        </article>
      ) : canSubmit ? (
        <>
          <div className="notice notice-info">
            New submissions are bound to your workspace: <strong>{organization?.name}</strong>.
          </div>
          <SubmissionForm
            initialValues={{
              organizationName: organization?.name,
              organizationSlug: organization?.slug,
              submitterName: user.name,
              contactEmail: user.email
            }}
            organizationLocked
          />
        </>
      ) : (
        <article className="feature-card banner-card">
          <div>
            <h3>Organization admin access required</h3>
            <p>
              Reviewer accounts can audit and publish releases, but only organization admins can create
              new submissions.
            </p>
          </div>
          <Link href={getDefaultRouteForUser(user)} className="button button-secondary">
            Open workspace
          </Link>
        </article>
      )}

      <article className="detail-section">
        <h2>Audit standard v1</h2>
        <div className="list-grid">
          <div className="list-card">
            <strong>Code open</strong>
            <span>Training, post-training, tokenizer, eval, inference, or skill workflow source must be disclosed.</span>
          </div>
          <div className="list-card">
            <strong>Weights or package artifacts open</strong>
            <span>Models need downloadable weights; skills need reusable package manifests and runnable assets.</span>
          </div>
          <div className="list-card">
            <strong>Data or fixtures open</strong>
            <span>Training data, dataset lineage, or replayable skill fixtures must be published with provenance and licensing.</span>
          </div>
          <div className="list-card">
            <strong>Licenses clear</strong>
            <span>Code, data, fixtures, and weights require explicit and machine-readable license separation.</span>
          </div>
          <div className="list-card">
            <strong>Reproducibility</strong>
            <span>Hardware, seeds, manifests, entrypoints, benchmark harnesses, and expected deltas need to be documented.</span>
          </div>
        </div>
      </article>
    </div>
  );
}
