"use client";

import { FormEvent, useMemo, useState } from "react";

type ReleaseType = "model" | "dataset" | "skill";

type FormState = {
  releaseType: ReleaseType;
  releaseName: string;
  slug: string;
  organizationName: string;
  organizationSlug: string;
  submitterName: string;
  contactEmail: string;
  summary: string;
  repositoryUrl: string;
  dataUrl: string;
  weightsUrl: string;
  licenseCode: string;
  licenseData: string;
  licenseWeights: string;
  reproducibilityNotes: string;
  evidenceNotes: string;
  artifactManifestUrl: string;
  benchmarkReportUrl: string;
};

const initialState: FormState = {
  releaseType: "model",
  releaseName: "",
  slug: "",
  organizationName: "",
  organizationSlug: "",
  submitterName: "",
  contactEmail: "",
  summary: "",
  repositoryUrl: "",
  dataUrl: "",
  weightsUrl: "",
  licenseCode: "Apache-2.0",
  licenseData: "",
  licenseWeights: "",
  reproducibilityNotes: "",
  evidenceNotes: "",
  artifactManifestUrl: "",
  benchmarkReportUrl: ""
};

type SubmissionFormProps = {
  initialValues?: Partial<FormState>;
  organizationLocked?: boolean;
};

function buildInitialState(initialValues?: Partial<FormState>): FormState {
  return {
    ...initialState,
    ...initialValues
  };
}

export function SubmissionForm({ initialValues, organizationLocked = false }: SubmissionFormProps) {
  const [form, setForm] = useState<FormState>(() => buildInitialState(initialValues));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const isModel = useMemo(() => form.releaseType === "model", [form.releaseType]);
  const isSkill = useMemo(() => form.releaseType === "skill", [form.releaseType]);

  const repositoryLabel = isSkill ? "Skill source URL" : "Training code URL";
  const dataLabel = isSkill
    ? "Fixtures / example data URL"
    : form.releaseType === "dataset"
      ? "Source data / recipe URL"
      : "Training data URL";
  const codeLicenseLabel = isSkill ? "Source license" : "Code license";
  const dataLicenseLabel = isSkill ? "Fixtures license" : "Data license";
  const manifestLabel = isSkill ? "Skill manifest URL *" : "Artifact manifest URL";
  const benchmarkLabel = isSkill ? "Validation report URL" : "Benchmark report URL";
  const summaryPlaceholder = isSkill
    ? "Describe the skill package, intended workflows, runtime requirements, and openness evidence."
    : "Describe the release, intended use cases, and openness evidence.";
  const reproducibilityPlaceholder = isSkill
    ? "Describe entrypoints, runtime assumptions, example fixtures, expected outputs, and how reviewers can replay the workflow."
    : "Describe hardware, seeds, recipes, eval harnesses, and expected deltas.";

  function updateField<Key extends keyof FormState>(key: Key, value: FormState[Key]) {
    setForm((current) => ({
      ...current,
      [key]: value
    }));
  }

  function updateReleaseType(releaseType: ReleaseType) {
    setForm((current) => ({
      ...current,
      releaseType,
      ...(releaseType === "model"
        ? {}
        : {
            weightsUrl: "",
            licenseWeights: ""
          })
    }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setSuccess(null);

    try {
      const response = await fetch("/api/submissions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(form)
      });

      const payload = (await response.json()) as { error?: string; submission?: { id: string } };

      if (!response.ok) {
        throw new Error(payload.error || "Failed to create submission");
      }

      setSuccess(`Submission created successfully. Review queue ID: ${payload.submission?.id}`);
      setForm(buildInitialState(initialValues));
    } catch (submissionError) {
      const message = submissionError instanceof Error ? submissionError.message : "Failed to create submission";
      setError(message);
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="detail-section stack" onSubmit={handleSubmit}>
      <div className="section-header compact-section-header">
        <span className="eyebrow">Release intake</span>
        <h2>Submit a model, dataset, or skill for L3 review</h2>
        <p>
          This form is live against the local submission database. Every entry becomes part of the reviewer queue,
          dashboard, and evidence trail.
        </p>
        {organizationLocked ? (
          <p>Organization identity is derived from your signed-in workspace and cannot be edited here.</p>
        ) : null}
      </div>

      <div className="form-grid two-column-form">
        <label className="field">
          <span>Release type</span>
          <select value={form.releaseType} onChange={(event) => updateReleaseType(event.target.value as ReleaseType)}>
            <option value="model">Model</option>
            <option value="dataset">Dataset</option>
            <option value="skill">Skill</option>
          </select>
        </label>

        <label className="field">
          <span>Release name</span>
          <input
            value={form.releaseName}
            onChange={(event) => updateField("releaseName", event.target.value)}
            placeholder={isSkill ? "Release Readiness Auditor v1.4" : "Atlas 7B Instruct v1.2"}
          />
        </label>

        <label className="field">
          <span>Release slug</span>
          <input value={form.slug} onChange={(event) => updateField("slug", event.target.value)} placeholder={isSkill ? "release-readiness-auditor-v1-4" : "atlas-7b-instruct-v1-2"} />
        </label>

        <label className="field">
          <span>Organization name</span>
          <input value={form.organizationName} onChange={(event) => updateField("organizationName", event.target.value)} placeholder="Open Frontier Labs" readOnly={organizationLocked} />
        </label>

        <label className="field">
          <span>Organization slug</span>
          <input value={form.organizationSlug} onChange={(event) => updateField("organizationSlug", event.target.value)} placeholder="open-frontier-labs" readOnly={organizationLocked} />
        </label>

        <label className="field">
          <span>Submitter name</span>
          <input value={form.submitterName} onChange={(event) => updateField("submitterName", event.target.value)} placeholder="Ada Lin" />
        </label>

        <label className="field">
          <span>Contact email</span>
          <input value={form.contactEmail} onChange={(event) => updateField("contactEmail", event.target.value)} placeholder="release@example.com" />
        </label>

        <label className="field field-full">
          <span>Summary</span>
          <textarea value={form.summary} onChange={(event) => updateField("summary", event.target.value)} placeholder={summaryPlaceholder} rows={4} />
        </label>

        <label className="field">
          <span>{repositoryLabel}</span>
          <input value={form.repositoryUrl} onChange={(event) => updateField("repositoryUrl", event.target.value)} placeholder={isSkill ? "https://github.com/org/skill-package" : "https://github.com/org/repo"} />
        </label>

        <label className="field">
          <span>{dataLabel}</span>
          <input value={form.dataUrl} onChange={(event) => updateField("dataUrl", event.target.value)} placeholder={isSkill ? "https://example.com/fixtures/release" : "https://example.com/datasets/release"} />
        </label>

        {isModel ? (
          <>
            <label className="field">
              <span>Weights URL *</span>
              <input value={form.weightsUrl} onChange={(event) => updateField("weightsUrl", event.target.value)} placeholder="https://example.com/models/weights" />
            </label>

            <label className="field">
              <span>Weights license *</span>
              <input value={form.licenseWeights} onChange={(event) => updateField("licenseWeights", event.target.value)} placeholder="Apache-2.0" />
            </label>
          </>
        ) : null}

        <label className="field">
          <span>{codeLicenseLabel}</span>
          <input value={form.licenseCode} onChange={(event) => updateField("licenseCode", event.target.value)} placeholder="Apache-2.0" />
        </label>

        <label className="field">
          <span>{dataLicenseLabel}</span>
          <input value={form.licenseData} onChange={(event) => updateField("licenseData", event.target.value)} placeholder={isSkill ? "CC-BY-4.0" : "ODC-BY-1.0"} />
        </label>

        <label className="field field-full">
          <span>Reproducibility notes</span>
          <textarea value={form.reproducibilityNotes} onChange={(event) => updateField("reproducibilityNotes", event.target.value)} placeholder={reproducibilityPlaceholder} rows={4} />
        </label>

        <label className="field field-full">
          <span>Evidence notes</span>
          <textarea value={form.evidenceNotes} onChange={(event) => updateField("evidenceNotes", event.target.value)} placeholder="Add supporting notes, known limitations, and reviewer guidance." rows={3} />
        </label>

        <label className="field">
          <span>{manifestLabel}</span>
          <input value={form.artifactManifestUrl} onChange={(event) => updateField("artifactManifestUrl", event.target.value)} placeholder={isSkill ? "https://example.com/skills/skill.yaml" : "https://example.com/manifests/release.json"} />
        </label>

        <label className="field">
          <span>{benchmarkLabel}</span>
          <input value={form.benchmarkReportUrl} onChange={(event) => updateField("benchmarkReportUrl", event.target.value)} placeholder={isSkill ? "https://example.com/reports/validation" : "https://example.com/benchmarks/report"} />
        </label>
      </div>

      {(error || success) && (
        <div className={`notice ${error ? "notice-error" : "notice-success"}`}>
          {error || success}
        </div>
      )}

      <div className="card-actions">
        <button type="submit" className="button button-primary" disabled={pending}>
          {pending ? "Submitting..." : "Create submission"}
        </button>
        <span className="muted">All submissions land in the reviewer dashboard immediately.</span>
      </div>
    </form>
  );
}
