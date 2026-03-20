import "server-only";

import {
  CatalogResourceType,
  type Prisma,
  type ReleaseType,
  ResourceLifecycleStatus,
  ResourceVersionStatus,
  ResourceVisibility
} from "@/generated/prisma/sqlite";

import type {
  AuditDimension,
  EvaluationResult,
  FileArtifact,
  GovernanceItem,
  SkillContractField,
  SkillExample,
  SkillPackage,
  SkillPackageRelease,
  TrainingStage
} from "@/lib/types";

const submissionPublicationInclude = {
  organization: {
    select: {
      id: true,
      slug: true,
      name: true
    }
  },
  artifacts: {
    orderBy: {
      createdAt: "asc"
    }
  },
  publishedResourceVersion: {
    include: {
      resource: {
        select: {
          id: true,
          slug: true,
          resourceType: true,
          organizationId: true
        }
      }
    }
  }
} satisfies Prisma.SubmissionInclude;

type SubmissionForPublication = Prisma.SubmissionGetPayload<{
  include: typeof submissionPublicationInclude;
}>;

type PublishedResourceLink = {
  slug: string;
  resourceType: CatalogResourceType;
  href: string;
  version: string;
  publishedAt: Date | null;
};

function formatDateLabel(value: Date) {
  return value.toISOString().slice(0, 10);
}

function formatFileSize(sizeBytes?: number | null) {
  if (!sizeBytes || sizeBytes <= 0) {
    return "Linked artifact";
  }

  if (sizeBytes >= 1024 * 1024 * 1024) {
    return `${(sizeBytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  }

  if (sizeBytes >= 1024 * 1024) {
    return `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  if (sizeBytes >= 1024) {
    return `${Math.round(sizeBytes / 1024)} KB`;
  }

  return `${sizeBytes} B`;
}

function getResourceHref(resourceType: CatalogResourceType, slug: string): string {
  switch (resourceType) {
    case CatalogResourceType.model:
      return `/models/${slug}`;
    case CatalogResourceType.dataset:
      return `/datasets/${slug}`;
    case CatalogResourceType.skill:
      return `/skills/${slug}`;
    case CatalogResourceType.organization:
      return `/organizations/${slug}`;
    default:
      throw new Error(`Unsupported resource type: ${resourceType}`);
  }
}

function getCatalogResourceType(releaseType: ReleaseType) {
  switch (releaseType) {
    case "model":
      return CatalogResourceType.model;
    case "dataset":
      return CatalogResourceType.dataset;
    case "skill":
      return CatalogResourceType.skill;
  }
}

function getResourceOpennessTier(submission: SubmissionForPublication) {
  return submission.status === "approved" ? "L3 Fully Open" : "L3 Review Pending";
}

function buildSubmissionDescription(submission: SubmissionForPublication) {
  return [
    submission.summary,
    `Published from the review queue on ${formatDateLabel(submission.reviewedAt ?? submission.updatedAt)}.`,
    submission.reproducibilityNotes,
    submission.evidenceNotes
  ]
    .filter(Boolean)
    .join("\n\n");
}

function buildSubmissionArtifacts(submission: SubmissionForPublication): FileArtifact[] {
  return submission.artifacts.map((artifact) => ({
    name: artifact.fileName || artifact.label,
    type: artifact.artifactType,
    size: formatFileSize(artifact.sizeBytes),
    description: artifact.storagePath
      ? `${artifact.label} uploaded into the review workspace and exposed via the product API.`
      : `${artifact.label} · ${artifact.url}`
  }));
}

function getSubmissionArtifactUrl(submission: SubmissionForPublication, artifactType: string) {
  return submission.artifacts.find((artifact) => artifact.artifactType === artifactType)?.url;
}

function buildSubmissionAudit(submission: SubmissionForPublication): AuditDimension[] {
  const tone = submission.status === "approved" ? "verified" : "reviewed";
  const requiresWeights = submission.releaseType === "model";
  const hasWeights = Boolean(submission.weightsUrl);
  const hasWeightLicense = Boolean(submission.licenseWeights);

  return [
    {
      key: "code",
      label: submission.releaseType === "skill" ? "Skill Source" : "Training Code",
      score: submission.repositoryUrl ? 100 : 0,
      status: submission.repositoryUrl ? tone : "missing",
      evidence: submission.repositoryUrl || "No public source repository was provided.",
      detail:
        submission.releaseType === "skill"
          ? "The submission includes public source code for the workflow package and its release surface."
          : "The submission includes public source code for training, evaluation, or packaging."
    },
    {
      key: "data",
      label: submission.releaseType === "skill" ? "Fixtures" : "Training Data",
      score: submission.dataUrl ? 100 : 0,
      status: submission.dataUrl ? tone : "missing",
      evidence:
        submission.dataUrl ||
        (submission.releaseType === "skill"
          ? "No public fixtures or replay bundle was provided."
          : "No public training data or recipe link was provided."),
      detail:
        submission.releaseType === "skill"
          ? "Skills publish example fixtures or replayable input bundles so maintainers can verify behavior locally."
          : "The release includes public training data or a reproducible open recipe."
    },
    {
      key: "weights",
      label:
        submission.releaseType === "model"
          ? "Weights"
          : submission.releaseType === "skill"
            ? "Package Completeness"
            : "Artifact Completeness",
      score: requiresWeights ? (hasWeights ? 100 : 0) : 100,
      status: requiresWeights ? (hasWeights ? tone : "missing") : tone,
      evidence: requiresWeights
        ? submission.weightsUrl || "No weights link was provided."
        : submission.releaseType === "skill"
          ? "Skill releases do not require model weights."
          : "Dataset releases do not require model weights.",
      detail: requiresWeights
        ? hasWeights
          ? "Downloadable weights are linked and ready for independent verification."
          : "Model submissions must publish weights to appear in the open catalog."
        : submission.releaseType === "skill"
          ? "Skill releases are treated as complete when source, fixtures, manifests, and reproducibility evidence are present."
          : "Dataset releases are treated as complete when source, dataset assets, and reproducibility evidence are present."
    },
    {
      key: "license",
      label: "License Separation",
      score: submission.licenseCode && submission.licenseData && (!requiresWeights || hasWeightLicense) ? 100 : 45,
      status:
        submission.licenseCode && submission.licenseData && (!requiresWeights || hasWeightLicense)
          ? tone
          : "missing",
      evidence: [submission.licenseCode, submission.licenseData, submission.licenseWeights].filter(Boolean).join(" / "),
      detail: "Code, data, fixtures, and weights are evaluated as separate licensing surfaces instead of a single generic label."
    },
    {
      key: "reproducibility",
      label: "Reproducibility",
      score: submission.reproducibilityNotes ? 92 : 0,
      status: submission.reproducibilityNotes ? tone : "missing",
      evidence: submission.reproducibilityNotes || "No reproducibility notes were provided.",
      detail:
        submission.releaseType === "skill"
          ? "Reviewers can replay the workflow through the manifest, fixtures, and documented runtime expectations."
          : "Reviewers can trace how to rerun the release with the documented recipe, evidence, and expected outputs."
    }
  ] as AuditDimension[];
}

function buildSubmissionGovernance(submission: SubmissionForPublication): GovernanceItem[] {
  return [
    {
      label: "Review workflow",
      value: `Published from the review queue after ${submission.status === "approved" ? "approval" : submission.status}.`
    },
    {
      label: "Maintainer contact",
      value: `${submission.submitterName} · ${submission.contactEmail}`
    },
    {
      label: "Evidence notes",
      value: submission.evidenceNotes || "No additional reviewer notes were attached to this release."
    }
  ];
}

function buildModelHighlights(submission: SubmissionForPublication) {
  return [
    "Published from an approved review submission with code, data, and weight evidence linked together.",
    `Primary training surface: ${submission.repositoryUrl}`,
    submission.weightsUrl ? "Downloadable weights were included at approval time." : "This release needs a refreshed weight link before any future re-review."
  ];
}

function buildModelTrainingRecipe(submission: SubmissionForPublication): TrainingStage[] {
  return [
    {
      title: "Open release intake",
      summary: submission.summary
    },
    {
      title: "Reproducibility handoff",
      summary: submission.reproducibilityNotes
    }
  ];
}

function buildModelEvaluations(submission: SubmissionForPublication): EvaluationResult[] {
  if (!submission.artifacts.some((artifact) => artifact.artifactType === "benchmark")) {
    return [];
  }

  return [
    {
      benchmark: "Submission validation",
      metric: "Linked report",
      split: "review",
      score: 100,
      unit: "",
      rank: 1
    }
  ];
}

function buildSkillExamples(submission: SubmissionForPublication): SkillExample[] {
  return [
    {
      title: "Replay the published workflow",
      scenario: "Clone the package, inspect the manifest, and execute the skill with the published fixtures.",
      command: `git clone ${submission.repositoryUrl}`,
      outcome: "Produces the exact source tree and manifest reviewers used during approval."
    },
    {
      title: "Inspect the manifest",
      scenario: "Open the manifest referenced during review to confirm entrypoints and contract details.",
      command: getSubmissionArtifactUrl(submission, "manifest") || `cat skills/${submission.slug}/skill.yaml`,
      outcome: "Surfaces the package contract and release metadata used for public listing."
    }
  ];
}

function buildSkillContractInputs(): SkillContractField[] {
  return [
    {
      name: "release_manifest",
      type: "string",
      required: true,
      description: "Path or URL to the release manifest or review bundle the skill should inspect."
    },
    {
      name: "output_dir",
      type: "string",
      required: false,
      description: "Optional output directory for structured logs, reports, and replay traces."
    }
  ];
}

function buildSkillContractOutputs(): SkillContractField[] {
  return [
    {
      name: "result_json",
      type: "json",
      required: true,
      description: "Machine-readable summary of the run outcome, evidence checks, and next actions."
    },
    {
      name: "report_markdown",
      type: "markdown",
      required: false,
      description: "Portable human-readable report for operators, reviewers, or downstream automation."
    }
  ];
}

function buildSkillPackageRelease(version: string, publishedAt: Date, compatibility: string[]): SkillPackageRelease[] {
  return [
    {
      version,
      publishedAt: formatDateLabel(publishedAt),
      changelog: "Submission-derived public package generated from an approved review record.",
      compatibility: compatibility.length > 0 ? compatibility : ["Portable CLI"]
    }
  ];
}

function buildGeneratedSkillPackage(submission: SubmissionForPublication, version: string): SkillPackage {
  const normalizedSlug = submission.slug.replaceAll("-", "_");
  const compatibility = submission.releaseType === "skill" ? ["Portable CLI", "Review workflow"] : [];

  return {
    packageName: `@${submission.organization.slug}/${submission.slug}`,
    latestVersion: version,
    repositoryUrl: submission.repositoryUrl,
    manifestPath: getSubmissionArtifactUrl(submission, "manifest") || `skills/${submission.slug}/skill.yaml`,
    entrypoint: `npx ${normalizedSlug}`,
    maintainers: [submission.submitterName],
    inputs: buildSkillContractInputs(),
    outputs: buildSkillContractOutputs(),
    releases: buildSkillPackageRelease(version, submission.reviewedAt ?? submission.updatedAt, compatibility)
  };
}

function buildModelVersionProfileData(submission: SubmissionForPublication) {
  const audit = buildSubmissionAudit(submission);
  const artifacts = buildSubmissionArtifacts(submission);
  const governance = buildSubmissionGovernance(submission);

  return {
    params: "Submission-derived release",
    contextWindow: "See reproducibility notes",
    downloads: submission.weightsUrl ? "Submission-linked" : "Pending",
    license: submission.licenseWeights || submission.licenseCode,
    opennessTier: getResourceOpennessTier(submission),
    modalitiesJson: JSON.stringify(["Text"]),
    tasksJson: JSON.stringify(["General purpose"]),
    datasetsJson: JSON.stringify([]),
    regionsJson: JSON.stringify(["Global"]),
    highlightsJson: JSON.stringify(buildModelHighlights(submission)),
    auditJson: JSON.stringify(audit),
    evaluationsJson: JSON.stringify(buildModelEvaluations(submission)),
    trainingRecipeJson: JSON.stringify(buildModelTrainingRecipe(submission)),
    governanceJson: JSON.stringify(governance),
    artifactsJson: JSON.stringify(artifacts)
  };
}

function buildDatasetVersionProfileData(submission: SubmissionForPublication) {
  const audit = buildSubmissionAudit(submission);
  const governance = buildSubmissionGovernance(submission);
  const averageScore = Math.round(audit.reduce((total, item) => total + item.score, 0) / audit.length);

  return {
    size: "Submission-derived dataset release",
    license: submission.licenseData,
    documentationScore: averageScore,
    provenance: submission.dataUrl,
    modalitiesJson: JSON.stringify(["Text"]),
    domainsJson: JSON.stringify(["General"]),
    governanceJson: JSON.stringify(governance)
  };
}

function buildSkillVersionProfileData(submission: SubmissionForPublication) {
  const audit = buildSubmissionAudit(submission);
  const artifacts = buildSubmissionArtifacts(submission);
  const governance = buildSubmissionGovernance(submission);
  const skillPackage = buildGeneratedSkillPackage(submission, submission.publishedResourceVersion?.version || "submission-v1");

  return {
    installs: "New",
    license: submission.licenseCode,
    opennessTier: getResourceOpennessTier(submission),
    categoriesJson: JSON.stringify(["Submission-derived"]),
    runtimesJson: JSON.stringify(["Portable CLI"]),
    supportedModelsJson: JSON.stringify([]),
    relatedDatasetsJson: JSON.stringify([]),
    auditJson: JSON.stringify(audit),
    quickstartJson: JSON.stringify([
      `git clone ${submission.repositoryUrl}`,
      `cd ${submission.slug}`,
      skillPackage.entrypoint
    ]),
    capabilitiesJson: JSON.stringify([
      "Publishes a reusable workflow package directly from an approved review submission.",
      "Ships reproducibility notes, fixtures, and manifest references as part of the public release.",
      "Creates a stable package contract that downstream operators can inspect and replay."
    ]),
    governanceJson: JSON.stringify(governance),
    artifactsJson: JSON.stringify(artifacts),
    examplesJson: JSON.stringify(buildSkillExamples(submission))
  };
}

async function upsertPublishedProfile(
  tx: Prisma.TransactionClient,
  submission: SubmissionForPublication,
  resourceVersionId: string
) {
  if (submission.releaseType === "model") {
    const data = buildModelVersionProfileData(submission);

    await tx.modelVersionProfile.upsert({
      where: { resourceVersionId },
      update: data,
      create: {
        resourceVersionId,
        ...data
      }
    });

    return;
  }

  if (submission.releaseType === "dataset") {
    const data = buildDatasetVersionProfileData(submission);

    await tx.datasetVersionProfile.upsert({
      where: { resourceVersionId },
      update: data,
      create: {
        resourceVersionId,
        ...data
      }
    });

    return;
  }

  const data = buildSkillVersionProfileData(submission);

  await tx.skillVersionProfile.upsert({
    where: { resourceVersionId },
    update: data,
    create: {
      resourceVersionId,
      ...data
    }
  });
}

async function getNextPublicationVersion(tx: Prisma.TransactionClient, resourceId: string) {
  const count = await tx.resourceVersion.count({
    where: {
      resourceId
    }
  });

  return `submission-v${count + 1}`;
}

async function getSubmissionForPublication(tx: Prisma.TransactionClient, submissionId: string) {
  return tx.submission.findUnique({
    where: { id: submissionId },
    include: submissionPublicationInclude
  });
}

export async function publishApprovedSubmissionToCatalog(
  tx: Prisma.TransactionClient,
  submissionId: string,
  actorId: string,
  actorName: string,
  now: Date
): Promise<PublishedResourceLink | null> {
  const submission = await getSubmissionForPublication(tx, submissionId);

  if (!submission || submission.status !== "approved") {
    return null;
  }

  const resourceType = getCatalogResourceType(submission.releaseType);
  const existingResource = await tx.resource.findFirst({
    where: {
      resourceType,
      slug: submission.slug
    },
    select: {
      id: true,
      organizationId: true,
      slug: true,
      resourceType: true
    }
  });

  if (existingResource && existingResource.organizationId !== submission.organizationId) {
    throw new Error(`A ${submission.releaseType} resource with slug \"${submission.slug}\" already exists in another organization`);
  }

  const resource =
    existingResource ||
    (await tx.resource.create({
      data: {
        slug: submission.slug,
        resourceType,
        visibility: ResourceVisibility.public,
        lifecycleStatus: ResourceLifecycleStatus.published,
        organizationId: submission.organizationId
      },
      select: {
        id: true,
        slug: true,
        resourceType: true,
        organizationId: true
      }
    }));

  const existingPublishedVersion = await tx.resourceVersion.findFirst({
    where: {
      sourceSubmissionId: submission.id
    },
    select: {
      id: true,
      version: true
    }
  });

  const versionValue = existingPublishedVersion?.version || (await getNextPublicationVersion(tx, resource.id));
  const description = buildSubmissionDescription(submission);
  const changelog = `Published automatically from approved submission ${submission.id.slice(0, 8)}.`;

  const resourceVersion = existingPublishedVersion
    ? await tx.resourceVersion.update({
        where: { id: existingPublishedVersion.id },
        data: {
          resourceId: resource.id,
          version: versionValue,
          title: submission.releaseName,
          summary: submission.summary,
          description,
          changelog,
          status: ResourceVersionStatus.published,
          createdById: actorId,
          sourceSubmissionId: submission.id,
          publishedAt: now
        },
        select: {
          id: true,
          version: true,
          publishedAt: true
        }
      })
    : await tx.resourceVersion.create({
        data: {
          resourceId: resource.id,
          version: versionValue,
          title: submission.releaseName,
          summary: submission.summary,
          description,
          changelog,
          status: ResourceVersionStatus.published,
          createdById: actorId,
          sourceSubmissionId: submission.id,
          publishedAt: now
        },
        select: {
          id: true,
          version: true,
          publishedAt: true
        }
      });

  await upsertPublishedProfile(
    tx,
    {
      ...submission,
      publishedResourceVersion: {
        id: resourceVersion.id,
        version: resourceVersion.version,
        publishedAt: resourceVersion.publishedAt,
        resource
      }
    } as SubmissionForPublication,
    resourceVersion.id
  );

  await tx.resource.update({
    where: { id: resource.id },
    data: {
      visibility: ResourceVisibility.public,
      lifecycleStatus: ResourceLifecycleStatus.published,
      currentPublishedVersionId: resourceVersion.id,
      organizationId: submission.organizationId
    }
  });

  await tx.submission.update({
    where: { id: submission.id },
    data: {
      reviewEvents: {
        create: {
          actor: actorName,
          eventType: "catalog_published",
          note: `Published to ${getResourceHref(resource.resourceType, resource.slug)} as ${resourceVersion.version}.`
        }
      }
    }
  });

  return {
    slug: resource.slug,
    resourceType: resource.resourceType,
    href: getResourceHref(resource.resourceType, resource.slug),
    version: resourceVersion.version,
    publishedAt: resourceVersion.publishedAt
  };
}

export function getSubmissionPublishedResourceLink(submission: {
  publishedResourceVersion?: {
    version: string;
    publishedAt: Date | null;
    resource: {
      slug: string;
      resourceType: CatalogResourceType;
    };
  } | null;
}): PublishedResourceLink | null {
  if (!submission.publishedResourceVersion) {
    return null;
  }

  return {
    slug: submission.publishedResourceVersion.resource.slug,
    resourceType: submission.publishedResourceVersion.resource.resourceType,
    href: getResourceHref(
      submission.publishedResourceVersion.resource.resourceType,
      submission.publishedResourceVersion.resource.slug
    ),
    version: submission.publishedResourceVersion.version,
    publishedAt: submission.publishedResourceVersion.publishedAt
  };
}

export function buildGeneratedSkillPackageFromSubmission(input: {
  slug: string;
  organizationSlug: string;
  submitterName: string;
  repositoryUrl: string;
  manifestPath?: string | null;
  version: string;
  publishedAt: Date;
  supportedModels: string[];
}) {
  const normalizedSlug = input.slug.replaceAll("-", "_");

  return {
    packageName: `@${input.organizationSlug}/${input.slug}`,
    latestVersion: input.version,
    repositoryUrl: input.repositoryUrl,
    manifestPath: input.manifestPath || `skills/${input.slug}/skill.yaml`,
    entrypoint: `npx ${normalizedSlug}`,
    maintainers: [input.submitterName],
    inputs: buildSkillContractInputs(),
    outputs: buildSkillContractOutputs(),
    releases: buildSkillPackageRelease(input.version, input.publishedAt, input.supportedModels)
  } satisfies SkillPackage;
}
