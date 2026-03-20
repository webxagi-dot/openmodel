import path from "path";
import { randomBytes, scryptSync } from "crypto";
import { mkdir, writeFile } from "fs/promises";

import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import prismaSqliteClient from "../generated/prisma/sqlite/index.js";

const {
  BackgroundJobStatus,
  CatalogResourceType,
  FollowTargetType,
  BackgroundJobType,
  DeploymentRunStatus,
  ResourceLifecycleStatus,
  ResourceVersionStatus,
  ResourceVisibility,
  NotificationLevel,
  NotificationStatus,
  OrganizationInviteStatus,
  PrismaClient,
  ReminderKind,
  ReportVisibility,
  UserRole,
  WorkerStatus
} = prismaSqliteClient;

const adapter = new PrismaBetterSqlite3({
  url: process.env.DATABASE_URL ?? "file:./prisma/dev.db"
});

const prisma = new PrismaClient({ adapter });
const storageRoot = path.join(process.cwd(), "storage", "artifacts");

function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

async function seedOrganization(input) {
  return prisma.organization.upsert({
    where: { slug: input.slug },
    update: {
      name: input.name,
      focus: input.focus,
      summary: input.summary,
      contactEmail: input.contactEmail
    },
    create: input
  });
}

async function seedUser(input, organizations) {
  const organizationId = input.organizationSlug ? organizations[input.organizationSlug]?.id : null;

  return prisma.user.upsert({
    where: { email: input.email },
    update: {
      name: input.name,
      passwordHash: hashPassword(input.password),
      role: input.role,
      title: input.title,
      organizationId
    },
    create: {
      email: input.email,
      name: input.name,
      passwordHash: hashPassword(input.password),
      role: input.role,
      title: input.title,
      organizationId
    }
  });
}

async function seedIdentityProvider(input, organizations) {
  return prisma.identityProvider.upsert({
    where: { slug: input.slug },
    update: {
      name: input.name,
      kind: input.kind,
      summary: input.summary,
      buttonLabel: input.buttonLabel,
      clientId: input.clientId,
      scopes: input.scopes,
      enabled: input.enabled,
      organizationId: input.organizationSlug ? organizations[input.organizationSlug]?.id : null
    },
    create: {
      slug: input.slug,
      name: input.name,
      kind: input.kind,
      summary: input.summary,
      buttonLabel: input.buttonLabel,
      clientId: input.clientId,
      scopes: input.scopes,
      enabled: input.enabled,
      organizationId: input.organizationSlug ? organizations[input.organizationSlug]?.id : null
    }
  });
}

async function seedOrganizationInvite(input, organizations, usersByEmail) {
  const organization = organizations[input.organizationSlug];
  const invitedBy = input.invitedByEmail ? usersByEmail[input.invitedByEmail] : null;

  return prisma.organizationInvite.create({
    data: {
      token: input.token,
      email: input.email,
      name: input.name,
      title: input.title,
      note: input.note,
      status: input.status,
      createdAt: input.createdAt,
      updatedAt: input.updatedAt ?? input.createdAt,
      expiresAt: input.expiresAt,
      acceptedAt: input.acceptedAt ?? null,
      organizationId: organization.id,
      invitedById: invitedBy?.id ?? null
    }
  });
}

async function seedDeploymentDestination(input, organizations, usersByEmail) {
  const organization = organizations[input.organizationSlug];
  const createdBy = input.createdByEmail ? usersByEmail[input.createdByEmail] : null;

  return prisma.deploymentDestination.upsert({
    where: {
      organizationId_name: {
        organizationId: organization.id,
        name: input.name
      }
    },
    update: {
      kind: input.kind,
      host: input.host,
      sshPort: input.sshPort,
      remoteUser: input.remoteUser,
      remotePath: input.remotePath,
      environment: input.environment,
      region: input.region,
      gpuClass: input.gpuClass,
      notes: input.notes,
      isPrimary: input.isPrimary,
      createdById: createdBy?.id ?? null
    },
    create: {
      name: input.name,
      kind: input.kind,
      host: input.host,
      sshPort: input.sshPort,
      remoteUser: input.remoteUser,
      remotePath: input.remotePath,
      environment: input.environment,
      region: input.region,
      gpuClass: input.gpuClass,
      notes: input.notes,
      isPrimary: input.isPrimary,
      organizationId: organization.id,
      createdById: createdBy?.id ?? null
    }
  });
}

async function seedDeploymentRun(input, organizations, usersByEmail, destinationsByKey) {
  const organization = organizations[input.organizationSlug];
  const requestedBy = input.requestedByEmail ? usersByEmail[input.requestedByEmail] : null;
  const destination = input.destinationName ? destinationsByKey[`${input.organizationSlug}:${input.destinationName}`] : null;

  return prisma.deploymentRun.create({
    data: {
      title: input.title,
      status: input.status,
      adapterLabel: input.adapterLabel,
      stackApiPath: input.stackApiPath,
      launchCommand: input.launchCommand,
      commandPreview: input.commandPreview ?? null,
      summary: input.summary ?? null,
      logExcerpt: input.logExcerpt ?? null,
      modelSlug: input.modelSlug,
      modelPresetId: input.modelPresetId,
      skillSlug: input.skillSlug ?? null,
      skillPresetId: input.skillPresetId ?? null,
      destinationId: destination?.id ?? null,
      destinationSnapshot: destination
        ? JSON.stringify({
            id: destination.id,
            name: destination.name,
            kind: destination.kind,
            host: destination.host,
            sshPort: destination.sshPort,
            remoteUser: destination.remoteUser,
            remotePath: destination.remotePath,
            environment: destination.environment,
            region: destination.region,
            gpuClass: destination.gpuClass,
            notes: destination.notes,
            isPrimary: destination.isPrimary
          })
        : null,
      requestedById: requestedBy?.id ?? null,
      organizationId: organization.id,
      createdAt: input.createdAt,
      updatedAt: input.updatedAt ?? input.createdAt,
      startedAt: input.startedAt ?? null,
      finishedAt: input.finishedAt ?? null,
      lastHeartbeatAt: input.lastHeartbeatAt ?? null
    }
  });
}

async function seedModelResource(input, organizations, usersByEmail) {
  const organization = organizations[input.organizationSlug];
  const createdBy = input.createdByEmail ? usersByEmail[input.createdByEmail] : null;

  const resource = await prisma.resource.create({
    data: {
      slug: input.slug,
      resourceType: CatalogResourceType.model,
      visibility: ResourceVisibility.public,
      lifecycleStatus: ResourceLifecycleStatus.published,
      organizationId: organization.id
    }
  });

  const version = await prisma.resourceVersion.create({
    data: {
      resourceId: resource.id,
      version: input.version,
      title: input.name,
      summary: input.summary,
      description: input.description,
      changelog: input.changelog ?? null,
      status: ResourceVersionStatus.published,
      createdById: createdBy?.id ?? null,
      publishedAt: input.publishedAt,
      createdAt: input.createdAt ?? input.publishedAt,
      updatedAt: input.updatedAt ?? input.publishedAt,
      modelProfile: {
        create: {
          params: input.params,
          contextWindow: input.contextWindow,
          downloads: input.downloads,
          license: input.license,
          opennessTier: input.opennessTier,
          modalitiesJson: JSON.stringify(input.modalities),
          tasksJson: JSON.stringify(input.tasks),
          datasetsJson: JSON.stringify(input.datasets),
          regionsJson: JSON.stringify(input.regions),
          highlightsJson: JSON.stringify(input.highlights),
          auditJson: JSON.stringify(input.audit),
          evaluationsJson: JSON.stringify(input.evaluations),
          trainingRecipeJson: JSON.stringify(input.trainingRecipe),
          governanceJson: JSON.stringify(input.governance),
          artifactsJson: JSON.stringify(input.artifacts)
        }
      }
    }
  });

  await prisma.resource.update({
    where: { id: resource.id },
    data: {
      currentPublishedVersionId: version.id
    }
  });

  return resource;
}

async function seedDatasetResource(input, organizations, usersByEmail) {
  const organization = organizations[input.organizationSlug];
  const createdBy = input.createdByEmail ? usersByEmail[input.createdByEmail] : null;

  const resource = await prisma.resource.create({
    data: {
      slug: input.slug,
      resourceType: CatalogResourceType.dataset,
      visibility: ResourceVisibility.public,
      lifecycleStatus: ResourceLifecycleStatus.published,
      organizationId: organization.id
    }
  });

  const version = await prisma.resourceVersion.create({
    data: {
      resourceId: resource.id,
      version: input.version,
      title: input.name,
      summary: input.summary,
      description: input.description,
      changelog: input.changelog ?? null,
      status: ResourceVersionStatus.published,
      createdById: createdBy?.id ?? null,
      publishedAt: input.publishedAt,
      createdAt: input.createdAt ?? input.publishedAt,
      updatedAt: input.updatedAt ?? input.publishedAt,
      datasetProfile: {
        create: {
          size: input.size,
          license: input.license,
          documentationScore: input.documentationScore,
          provenance: input.provenance,
          modalitiesJson: JSON.stringify(input.modalities),
          domainsJson: JSON.stringify(input.domains),
          governanceJson: JSON.stringify(input.governance)
        }
      }
    }
  });

  await prisma.resource.update({
    where: { id: resource.id },
    data: {
      currentPublishedVersionId: version.id
    }
  });

  return resource;
}

async function seedSkillResource(input, organizations, usersByEmail) {
  const organization = organizations[input.organizationSlug];
  const createdBy = input.createdByEmail ? usersByEmail[input.createdByEmail] : null;

  const resource = await prisma.resource.create({
    data: {
      slug: input.slug,
      resourceType: CatalogResourceType.skill,
      visibility: ResourceVisibility.public,
      lifecycleStatus: ResourceLifecycleStatus.published,
      organizationId: organization.id
    }
  });

  const version = await prisma.resourceVersion.create({
    data: {
      resourceId: resource.id,
      version: input.version,
      title: input.name,
      summary: input.summary,
      description: input.description,
      changelog: input.changelog ?? null,
      status: ResourceVersionStatus.published,
      createdById: createdBy?.id ?? null,
      publishedAt: input.publishedAt,
      createdAt: input.createdAt ?? input.publishedAt,
      updatedAt: input.updatedAt ?? input.publishedAt,
      skillProfile: {
        create: {
          installs: input.installs,
          license: input.license,
          opennessTier: input.opennessTier,
          categoriesJson: JSON.stringify(input.categories),
          runtimesJson: JSON.stringify(input.runtimes),
          supportedModelsJson: JSON.stringify(input.supportedModels),
          relatedDatasetsJson: JSON.stringify(input.relatedDatasets),
          auditJson: JSON.stringify(input.audit),
          quickstartJson: JSON.stringify(input.quickstart),
          capabilitiesJson: JSON.stringify(input.capabilities),
          governanceJson: JSON.stringify(input.governance),
          artifactsJson: JSON.stringify(input.artifacts),
          examplesJson: JSON.stringify(input.examples)
        }
      }
    }
  });

  await prisma.resource.update({
    where: { id: resource.id },
    data: {
      currentPublishedVersionId: version.id
    }
  });

  return resource;
}

async function seedOAuthAccount(input, providers, usersByEmail) {
  const provider = providers[input.providerSlug];
  const user = usersByEmail[input.userEmail];

  return prisma.oAuthAccount.upsert({
    where: {
      providerId_providerAccountId: {
        providerId: provider.id,
        providerAccountId: input.providerAccountId
      }
    },
    update: {
      email: input.email,
      displayName: input.displayName,
      userId: user.id,
      lastLoginAt: input.lastLoginAt ?? null
    },
    create: {
      providerId: provider.id,
      providerAccountId: input.providerAccountId,
      email: input.email,
      displayName: input.displayName,
      userId: user.id,
      lastLoginAt: input.lastLoginAt ?? null
    }
  });
}

async function seedCollection(input, usersByEmail) {
  const owner = usersByEmail[input.ownerEmail];

  return prisma.collection.create({
    data: {
      slug: input.slug,
      title: input.title,
      summary: input.summary,
      description: input.description ?? null,
      isFeatured: input.isFeatured ?? false,
      isPublic: true,
      ownerId: owner.id,
      items: {
        create: input.items.map((item, index) => ({
          resourceType: item.resourceType,
          resourceSlug: item.resourceSlug,
          note: item.note ?? null,
          sortOrder: item.sortOrder ?? index
        }))
      }
    }
  });
}

async function seedDiscussionThread(input, usersByEmail) {
  const author = usersByEmail[input.authorEmail];
  const createdAt = input.createdAt ?? new Date();
  const updatedAt = input.updatedAt ?? createdAt;

  return prisma.discussionThread.create({
    data: {
      title: input.title,
      body: input.body,
      resourceType: input.resourceType,
      resourceSlug: input.resourceSlug,
      createdAt,
      updatedAt,
      createdById: author.id,
      posts: {
        create: (input.posts ?? []).map((post) => ({
          body: post.body,
          createdAt: post.createdAt ?? updatedAt,
          updatedAt: post.updatedAt ?? post.createdAt ?? updatedAt,
          authorId: usersByEmail[post.authorEmail].id
        }))
      }
    }
  });
}

async function seedFollow(input, usersByEmail) {
  const user = usersByEmail[input.userEmail];

  return prisma.follow.create({
    data: {
      userId: user.id,
      targetType: input.targetType,
      targetKey: input.targetKey
    }
  });
}

async function createLocalArtifact(input, usersByEmail) {
  const storagePath = `${input.submissionKey}/${input.artifactId}-${input.fileName}`;
  const absolutePath = path.join(storageRoot, storagePath);
  const content = input.content.trimStart();

  await mkdir(path.dirname(absolutePath), { recursive: true });
  await writeFile(absolutePath, content);

  return {
    id: input.artifactId,
    label: input.label,
    artifactType: input.artifactType,
    url: `/api/artifacts/${input.artifactId}`,
    fileName: input.fileName,
    mimeType: input.mimeType,
    sizeBytes: Buffer.byteLength(content),
    storagePath,
    uploadedById: usersByEmail[input.uploadedByEmail]?.id ?? null
  };
}

async function seedSubmission(
  { organizationSlug, submission, artifacts, reviewEvents, assignments = [] },
  organizations,
  usersByEmail
) {
  const organization = organizations[organizationSlug];

  const existing = await prisma.submission.findFirst({
    where: {
      organizationId: organization.id,
      slug: submission.slug
    },
    select: { id: true }
  });

  const normalizedArtifacts = artifacts.map((artifact) => ({
    ...artifact,
    uploadedById: artifact.uploadedByEmail ? usersByEmail[artifact.uploadedByEmail]?.id ?? null : artifact.uploadedById ?? null
  }));

  const normalizedAssignments = assignments.map((assignment) => {
    const reviewer = usersByEmail[assignment.reviewerEmail];
    const assignedBy = usersByEmail[assignment.assignedByEmail];

    return {
      reviewerId: reviewer.id,
      reviewerName: reviewer.name,
      reviewerEmail: reviewer.email,
      assignedById: assignedBy.id,
      dueAt: assignment.dueAt,
      completedAt: assignment.completedAt ?? null,
      reminders: assignment.reminders?.length
        ? {
            create: assignment.reminders.map((reminder) => ({
              reminderKind: reminder.reminderKind,
              note: reminder.note,
              createdAt: reminder.createdAt,
              sentAt: reminder.sentAt,
              actorId: reminder.actorEmail ? usersByEmail[reminder.actorEmail]?.id ?? null : null
            }))
          }
        : undefined
    };
  });

  const payload = {
    ...submission,
    organizationId: organization.id,
    artifacts: { create: normalizedArtifacts },
    reviewEvents: { create: reviewEvents },
    assignments: { create: normalizedAssignments }
  };

  if (existing) {
    await prisma.notification.deleteMany({ where: { submissionId: existing.id } });
    await prisma.submissionArtifact.deleteMany({ where: { submissionId: existing.id } });
    await prisma.reviewEvent.deleteMany({ where: { submissionId: existing.id } });
    await prisma.reviewerAssignment.deleteMany({ where: { submissionId: existing.id } });

    await prisma.submission.update({
      where: { id: existing.id },
      data: payload
    });
  } else {
    await prisma.submission.create({ data: payload });
  }

  return prisma.submission.findFirst({
    where: {
      organizationId: organization.id,
      slug: submission.slug
    },
    select: {
      id: true,
      releaseName: true,
      organizationId: true,
      organization: {
        select: {
          id: true,
          slug: true,
          name: true
        }
      }
    }
  });
}

async function main() {
  await prisma.session.deleteMany();
  await prisma.follow.deleteMany();
  await prisma.discussionPost.deleteMany();
  await prisma.discussionThread.deleteMany();
  await prisma.collectionItem.deleteMany();
  await prisma.collection.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.notificationPreference.deleteMany();
  await prisma.organizationInvite.deleteMany();
  await prisma.skillVersionProfile.deleteMany();
  await prisma.datasetVersionProfile.deleteMany();
  await prisma.modelVersionProfile.deleteMany();
  await prisma.resourceVersion.deleteMany();
  await prisma.resource.deleteMany();
  await prisma.deploymentRun.deleteMany();
  await prisma.deploymentDestination.deleteMany();
  await prisma.backgroundJob.deleteMany();
  await prisma.jobWorker.deleteMany();
  await prisma.oAuthAccount.deleteMany();
  await prisma.identityProvider.deleteMany();

  const organizationInputs = [
    {
      slug: "open-frontier-labs",
      name: "Open Frontier Labs",
      focus: "Multilingual foundation models",
      summary: "Research group focused on sovereign, fully open text models.",
      contactEmail: "release@openfrontier.example"
    },
    {
      slug: "commons-compute",
      name: "Commons Compute",
      focus: "Code and agent models",
      summary: "Open infrastructure team building transparent code models.",
      contactEmail: "ops@commonscompute.example"
    },
    {
      slug: "open-vision-guild",
      name: "Open Vision Guild",
      focus: "Multimodal openness",
      summary: "Consortium shipping attributed multimodal datasets and auditable VLMs.",
      contactEmail: "submissions@openvision.example"
    }
  ];

  const organizations = {};
  for (const input of organizationInputs) {
    organizations[input.slug] = await seedOrganization(input);
  }

  const userInputs = [
    {
      email: "maya@openmodelhub.local",
      name: "Maya Chen",
      role: UserRole.reviewer,
      title: "Senior reviewer",
      password: "reviewer123"
    },
    {
      email: "jon@openmodelhub.local",
      name: "Jon Park",
      role: UserRole.reviewer,
      title: "Code and data reviewer",
      password: "reviewer123"
    },
    {
      email: "sasha@openmodelhub.local",
      name: "Sasha Gomez",
      role: UserRole.reviewer,
      title: "Multimodal reviewer",
      password: "reviewer123"
    },
    {
      email: "release@openfrontier.example",
      name: "Ada Lin",
      role: UserRole.org_admin,
      title: "Release manager",
      organizationSlug: "open-frontier-labs",
      password: "orgadmin123"
    },
    {
      email: "ops@commonscompute.example",
      name: "Nico Park",
      role: UserRole.org_admin,
      title: "Organization admin",
      organizationSlug: "commons-compute",
      password: "orgadmin123"
    },
    {
      email: "submissions@openvision.example",
      name: "Lina Costa",
      role: UserRole.org_admin,
      title: "Dataset publisher",
      organizationSlug: "open-vision-guild",
      password: "orgadmin123"
    }
  ];

  const usersByEmail = {};
  for (const input of userInputs) {
    const user = await seedUser(input, organizations);
    usersByEmail[input.email] = user;
  }

  const now = Date.now();

  const modelResourceInputs = [
    {
      organizationSlug: "open-frontier-labs",
      createdByEmail: "release@openfrontier.example",
      slug: "atlas-7b-instruct",
      version: "1.2.0",
      name: "Atlas 7B Instruct",
      summary: "Fully open bilingual instruct model optimized for enterprise copilots and sovereign deployments.",
      description:
        "Atlas 7B Instruct is a production-ready chat model with complete disclosure across training code, pretraining corpus recipes, alignment data, evaluation harnesses, and release weights.",
      params: "7B",
      contextWindow: "128K",
      downloads: "182K",
      license: "Apache-2.0 + Open Data Commons Attribution",
      opennessTier: "L3 Fully Open",
      modalities: ["Text"],
      tasks: ["Chat", "RAG", "Reasoning"],
      datasets: ["atlas-corpus-v2", "civic-dialogue-open"],
      regions: ["Global", "China-ready", "EU-ready"],
      audit: [
        {
          key: "code",
          label: "Training Code",
          score: 100,
          status: "verified",
          evidence: "Complete trainer, data pipeline, and inference stack published.",
          detail: "Repository contains pretraining, SFT, DPO, tokenizer, eval, and deployment manifests."
        },
        {
          key: "weights",
          label: "Weights",
          score: 100,
          status: "verified",
          evidence: "Base + instruct checkpoints and optimizer states mirrored.",
          detail: "BF16, INT8, and GGUF exports are available with SHA256 checksums."
        },
        {
          key: "data",
          label: "Training Data",
          score: 96,
          status: "verified",
          evidence: "Open corpus manifests and cleaned training shards released.",
          detail: "Raw source lists, cleaning rules, dedupe hashes, and redaction policies are documented."
        },
        {
          key: "license",
          label: "Licensing",
          score: 98,
          status: "verified",
          evidence: "Code, weights, and data licenses are explicitly separated.",
          detail: "Commercial usage, redistribution, and attribution obligations are machine-readable."
        },
        {
          key: "reproducibility",
          label: "Reproducibility",
          score: 92,
          status: "reviewed",
          evidence: "Recipe reproduces 98.4% benchmark parity on 256 H100-equivalent GPUs.",
          detail: "Infra templates, seeds, and expected metric deltas are published."
        }
      ],
      evaluations: [
        { benchmark: "MMLU", metric: "accuracy", split: "5-shot", score: 71.8, unit: "%", rank: 2 },
        { benchmark: "MT-Bench", metric: "score", split: "judge-v2", score: 8.4, unit: "/10", rank: 1 },
        { benchmark: "TruthfulQA", metric: "mc2", split: "default", score: 58.7, unit: "%", rank: 2 }
      ],
      trainingRecipe: [
        {
          title: "Pretraining",
          summary: "3.6T open tokens across academic, technical, legal, and multilingual web corpora with aggressive provenance filtering."
        },
        {
          title: "Supervised Alignment",
          summary: "4.8M conversation pairs sourced from open instruction datasets, synthetic self-play, and domain experts."
        },
        {
          title: "Preference Optimization",
          summary: "Direct preference optimization with 280K transparent preference pairs and full annotation rubric release."
        }
      ],
      governance: [
        { label: "PII policy", value: "Regex + model-assisted redaction with manual audits on high-risk shards." },
        { label: "Geo coverage", value: "English 52%, Chinese 19%, European languages 21%, others 8%." },
        { label: "Safety notes", value: "Model card includes misuse, jailbreak, and low-resource language failure analysis." }
      ],
      artifacts: [
        { name: "atlas-7b-base.bf16", type: "weights", size: "13.4 GB", description: "Base checkpoint for continued pretraining." },
        { name: "atlas-7b-instruct.bf16", type: "weights", size: "13.6 GB", description: "Instruction-tuned flagship checkpoint." },
        { name: "atlas-tokenizer-v2", type: "tokenizer", size: "95 MB", description: "Tokenizer merges, vocab, and normalization rules." },
        { name: "atlas-train-recipe", type: "code", size: "2.4 MB", description: "YAML recipes and launcher configs for reproducibility." }
      ],
      highlights: [
        "Full training data release with lineage manifests",
        "Enterprise-friendly license separation",
        "Production-focused instruction quality with multilingual coverage"
      ],
      changelog: "Initial database-backed published model version.",
      publishedAt: new Date("2026-03-01T00:00:00.000Z"),
      createdAt: new Date("2026-02-27T00:00:00.000Z"),
      updatedAt: new Date("2026-03-01T00:00:00.000Z")
    },
    {
      organizationSlug: "commons-compute",
      createdByEmail: "ops@commonscompute.example",
      slug: "polaris-code-15b",
      version: "2.0.0",
      name: "Polaris Code 15B",
      summary: "Open code model with transparent data provenance, benchmark harnesses, and repo-level dedupe metadata.",
      description:
        "Polaris Code 15B targets agentic IDE tooling and code review workflows with fully disclosed code-heavy training recipes and evaluation traces.",
      params: "15B",
      contextWindow: "64K",
      downloads: "96K",
      license: "Apache-2.0 + OpenRAIL-Data",
      opennessTier: "L3 Fully Open",
      modalities: ["Text", "Code"],
      tasks: ["Code Generation", "Code Review", "Agents"],
      datasets: ["forge-stack-open", "atlas-corpus-v2"],
      regions: ["Global", "US", "India"],
      audit: [
        {
          key: "code",
          label: "Training Code",
          score: 100,
          status: "verified",
          evidence: "Data curation, packing, and trainer code are complete and reproducible.",
          detail: "The repository includes exact dependency locks and distributed launch configs."
        },
        {
          key: "weights",
          label: "Weights",
          score: 100,
          status: "verified",
          evidence: "Every published variant includes checksum manifests and signed release notes.",
          detail: "Base, instruct, and tool-use variants are mirrored in multiple formats."
        },
        {
          key: "data",
          label: "Training Data",
          score: 94,
          status: "verified",
          evidence: "Repo-level licenses and exclusion sets are bundled with the corpus release.",
          detail: "Open source code snapshots, issue threads, tests, and documentation are versioned."
        },
        {
          key: "license",
          label: "Licensing",
          score: 97,
          status: "verified",
          evidence: "Code and data licensing conflicts are surfaced in model card governance notes.",
          detail: "Exported machine-readable SBOM supports procurement and legal review."
        },
        {
          key: "reproducibility",
          label: "Reproducibility",
          score: 95,
          status: "verified",
          evidence: "Third-party community rerun reproduced benchmark deltas within tolerance.",
          detail: "Full eval harnesses and harness seeds are part of the release."
        }
      ],
      evaluations: [
        { benchmark: "HumanEval", metric: "pass@1", split: "default", score: 64.2, unit: "%", rank: 1 },
        { benchmark: "MBPP", metric: "pass@1", split: "default", score: 71.9, unit: "%", rank: 1 },
        { benchmark: "SWE-lite", metric: "resolution", split: "verified", score: 28.4, unit: "%", rank: 1 }
      ],
      trainingRecipe: [
        {
          title: "Corpus assembly",
          summary: "Public repositories filtered by permissive licensing, test density, issue quality, and malware heuristics."
        },
        {
          title: "Curriculum tuning",
          summary: "Multi-stage schedule alternating synthesis, repair, explanation, and diff prediction tasks."
        },
        {
          title: "Tool-use posttraining",
          summary: "Transparent agent trajectories for retrieval, static analysis, and unit test execution."
        }
      ],
      governance: [
        { label: "Exclusions", value: "Copyleft-incompatible or unknown-license repos removed before packing." },
        { label: "Security", value: "Malware heuristics, secret scanning, and dependency risk flags released with each shard." },
        { label: "Human review", value: "Random samples from all top languages audited by maintainers every release." }
      ],
      artifacts: [
        { name: "polaris-code-15b.bf16", type: "weights", size: "28.8 GB", description: "Full precision checkpoint with tool-use heads." },
        { name: "polaris-code-15b-int8", type: "weights", size: "15.1 GB", description: "INT8 deployment-optimized export." },
        { name: "forge-stack-open-v1", type: "dataset", size: "6.2 TB", description: "Exact training snapshot manifest and curated shards." },
        { name: "polaris-eval-harness", type: "code", size: "1.1 MB", description: "Benchmark scripts and dataset adapters." }
      ],
      highlights: [
        "Transparent code corpus provenance",
        "Benchmark traces included for every release",
        "Tool-use alignment optimized for developer workflows"
      ],
      changelog: "Initial database-backed published model version.",
      publishedAt: new Date("2026-02-19T00:00:00.000Z"),
      createdAt: new Date("2026-02-16T00:00:00.000Z"),
      updatedAt: new Date("2026-02-19T00:00:00.000Z")
    },
    {
      organizationSlug: "open-vision-guild",
      createdByEmail: "submissions@openvision.example",
      slug: "orion-vlm-9b",
      version: "1.1.0",
      name: "Orion VLM 9B",
      summary: "Vision-language model with open image-text data, caption filters, and multilingual multimodal evaluation tracks.",
      description:
        "Orion VLM 9B offers document understanding, chart QA, and multimodal chat while publishing the full dataset lineage, image source policy, and alignment stack.",
      params: "9B",
      contextWindow: "32K + 8 images",
      downloads: "74K",
      license: "Apache-2.0 + CC-BY-4.0",
      opennessTier: "L3 Fully Open",
      modalities: ["Text", "Vision"],
      tasks: ["VQA", "OCR", "Multimodal Chat"],
      datasets: ["vision-dialogue-open", "atlas-corpus-v2"],
      regions: ["Global", "Latin America", "SEA"],
      audit: [
        {
          key: "code",
          label: "Training Code",
          score: 99,
          status: "verified",
          evidence: "Image encoder, projector, and chat training pipeline are released.",
          detail: "Preprocessing and augmentation configs are aligned with released weights."
        },
        {
          key: "weights",
          label: "Weights",
          score: 100,
          status: "verified",
          evidence: "Image encoder, connector, and language backbone checkpoints are downloadable.",
          detail: "Vision tower initialization and finetune deltas are packaged separately."
        },
        {
          key: "data",
          label: "Training Data",
          score: 93,
          status: "verified",
          evidence: "Open image-text dataset bundle includes alt-text source tags and removal API.",
          detail: "All sources expose provenance, license, and recrawl timestamps."
        },
        {
          key: "license",
          label: "Licensing",
          score: 96,
          status: "verified",
          evidence: "Image and text sources keep original license attribution in the manifest.",
          detail: "Commercial compatibility is documented by source class."
        },
        {
          key: "reproducibility",
          label: "Reproducibility",
          score: 91,
          status: "reviewed",
          evidence: "Community reruns reproduced chart QA and OCR deltas within 1.6 points.",
          detail: "Synthetic caption generation seeds and prompts are provided."
        }
      ],
      evaluations: [
        { benchmark: "MMMU", metric: "accuracy", split: "validation", score: 51.4, unit: "%", rank: 1 },
        { benchmark: "ChartQA", metric: "accuracy", split: "test", score: 78.6, unit: "%", rank: 1 },
        { benchmark: "DocVQA", metric: "ANLS", split: "test", score: 84.2, unit: "%", rank: 2 }
      ],
      trainingRecipe: [
        {
          title: "Vision corpus",
          summary: "Open image-text pairs filtered by attribution availability, sensitive content classifiers, and dedupe on perceptual hashes."
        },
        {
          title: "Instruction mixing",
          summary: "Document QA, chart reasoning, grounding, OCR, and image-safe chat tasks balanced via curriculum schedules."
        },
        {
          title: "Multilingual alignment",
          summary: "Synthetic and human QA in six languages with released annotation templates."
        }
      ],
      governance: [
        { label: "Image sourcing", value: "Only sources with redistribution-compatible licenses are retained." },
        { label: "Removal policy", value: "Manifest-level takedown workflow with tombstones and downstream notices." },
        { label: "Bias review", value: "Protected-attribute sampling audits released for OCR and people-centric tasks." }
      ],
      artifacts: [
        { name: "orion-vlm-9b.bf16", type: "weights", size: "18.9 GB", description: "Vision-language checkpoint for research and deployment." },
        { name: "orion-projector-v2", type: "weights", size: "420 MB", description: "Connector weights for multimodal fusion." },
        { name: "vision-dialogue-open", type: "dataset", size: "2.9 TB", description: "Open image-text and multimodal instruction bundle." },
        { name: "orion-vision-recipes", type: "code", size: "3.1 MB", description: "Augmentation, packing, and evaluation recipes." }
      ],
      highlights: [
        "Open multimodal data pipeline",
        "Strong document and chart performance",
        "Explicit image-source and removal governance"
      ],
      changelog: "Initial database-backed published model version.",
      publishedAt: new Date("2026-02-25T00:00:00.000Z"),
      createdAt: new Date("2026-02-22T00:00:00.000Z"),
      updatedAt: new Date("2026-02-25T00:00:00.000Z")
    }
  ];

  const datasetResourceInputs = [
    {
      organizationSlug: "open-frontier-labs",
      createdByEmail: "release@openfrontier.example",
      slug: "atlas-corpus-v2",
      version: "2.0.0",
      name: "Atlas Corpus v2",
      summary: "Multilingual text corpus with source-level licensing, redaction logs, and dedupe manifests.",
      description:
        "Atlas Corpus v2 is the core text training dataset for several fully open models, with a heavy emphasis on provenance transparency and redaction controls.",
      size: "3.6T tokens",
      license: "ODC-BY-1.0",
      modalities: ["Text"],
      domains: ["Web", "Academic", "Legal", "Public sector"],
      documentationScore: 97,
      provenance: "Source manifests, crawl timestamps, license classes, and removal records published.",
      governance: [
        { label: "PII handling", value: "Hybrid redaction pipeline with regex, classifiers, and 1% manual spot checks." },
        { label: "Data lineage", value: "Every shard points back to source URL, fetch date, and transformation chain." },
        { label: "Takedowns", value: "Public takedown list and delta patches are shipped monthly." }
      ],
      changelog: "Initial database-backed published dataset version.",
      publishedAt: new Date("2026-02-26T00:00:00.000Z"),
      createdAt: new Date("2026-02-20T00:00:00.000Z"),
      updatedAt: new Date("2026-02-26T00:00:00.000Z")
    },
    {
      organizationSlug: "open-frontier-labs",
      createdByEmail: "release@openfrontier.example",
      slug: "civic-dialogue-open",
      version: "1.0.0",
      name: "Civic Dialogue Open",
      summary: "Public-sector dialogue dataset with multilingual annotations, consent controls, and open safety review traces.",
      description:
        "Civic Dialogue Open packages public-service conversations, QA transcripts, and policy-oriented instruction data with explicit provenance, consent handling, and moderation annotations for sovereign deployment use cases.",
      size: "48M conversations + 320K policy QA pairs",
      license: "CC-BY-4.0 + ODC-BY-1.0",
      modalities: ["Text"],
      domains: ["Public sector", "Policy", "Customer support", "Multilingual dialogue"],
      documentationScore: 96,
      provenance: "Conversation sources, annotation policy, language mix, and redaction deltas are versioned in public manifests.",
      governance: [
        { label: "Consent policy", value: "Only public or explicitly licensed dialogue sources are admitted into release packs." },
        { label: "Redaction workflow", value: "High-risk PII spans are redacted with public audit logs and replayable delta files." },
        { label: "Language coverage", value: "English, Chinese, Spanish, Arabic, and French subsets publish separate quality notes." }
      ],
      changelog: "Initial database-backed published dataset version.",
      publishedAt: new Date("2026-02-24T00:00:00.000Z"),
      createdAt: new Date("2026-02-18T00:00:00.000Z"),
      updatedAt: new Date("2026-02-24T00:00:00.000Z")
    },
    {
      organizationSlug: "commons-compute",
      createdByEmail: "ops@commonscompute.example",
      slug: "forge-stack-open",
      version: "2026.02",
      name: "Forge Stack Open",
      summary: "Open software corpus with repo licenses, commit windows, security scans, and issue-linked metadata.",
      description:
        "Forge Stack Open is curated for code reasoning and software agents, bundling repositories, tests, issues, PR discussions, and documentation into a reproducible release.",
      size: "6.2 TB",
      license: "OpenRAIL-Data",
      modalities: ["Code", "Text"],
      domains: ["Software", "Documentation", "Issues"],
      documentationScore: 95,
      provenance: "Snapshot manifests include repo hash, branch, commit date, language mix, and licensing class.",
      governance: [
        { label: "Secret scanning", value: "All shards pass token, credential, and private-key detection before release." },
        { label: "License policy", value: "Permissive and review-cleared sources only; unknown licenses are excluded." },
        { label: "Security notes", value: "Malware and exploit examples are tagged for downstream filtering." }
      ],
      changelog: "Initial database-backed published dataset version.",
      publishedAt: new Date("2026-02-17T00:00:00.000Z"),
      createdAt: new Date("2026-02-12T00:00:00.000Z"),
      updatedAt: new Date("2026-02-17T00:00:00.000Z")
    },
    {
      organizationSlug: "open-vision-guild",
      createdByEmail: "submissions@openvision.example",
      slug: "vision-dialogue-open",
      version: "2026.02",
      name: "Vision Dialogue Open",
      summary: "Multimodal instruction dataset with document, chart, OCR, and conversational image grounding tasks.",
      description:
        "Vision Dialogue Open provides a fully attributed multimodal training bundle aimed at transparent document and visual reasoning research.",
      size: "980M image-text pairs + 24M instructions",
      license: "CC-BY-4.0",
      modalities: ["Vision", "Text"],
      domains: ["Documents", "Charts", "Grounding", "Education"],
      documentationScore: 94,
      provenance: "Each image entry includes source family, license class, recrawl status, and removal token.",
      governance: [
        { label: "Attribution", value: "Original creator and license metadata are preserved at row level." },
        { label: "Content safety", value: "Sensitive image classes filtered and separately documented for transparency." },
        { label: "Opt-out workflow", value: "Asset removal requests propagate to derivative instruction rows." }
      ],
      changelog: "Initial database-backed published dataset version.",
      publishedAt: new Date("2026-02-21T00:00:00.000Z"),
      createdAt: new Date("2026-02-16T00:00:00.000Z"),
      updatedAt: new Date("2026-02-21T00:00:00.000Z")
    }
  ];

  for (const input of modelResourceInputs) {
    await seedModelResource(input, organizations, usersByEmail);
  }

  for (const input of datasetResourceInputs) {
    await seedDatasetResource(input, organizations, usersByEmail);
  }

  const skillResourceInputs = [
    {
      organizationSlug: "open-frontier-labs",
      createdByEmail: "release@openfrontier.example",
      slug: "release-readiness-auditor",
      version: "1.4.0",
      name: "Release Readiness Auditor",
      summary: "Open-source reviewer skill that validates whether a model release ships code, data, weights, licenses, and reproducibility traces together.",
      description:
        "Release Readiness Auditor is a reusable skill package for pre-publish review. It inspects release manifests, checks that openness evidence is present, and emits a structured pass/fail handoff for operators.",
      categories: ["Review Ops", "Governance"],
      runtimes: ["Codex CLI", "TypeScript"],
      supportedModels: ["atlas-7b-instruct", "polaris-code-15b"],
      relatedDatasets: ["atlas-corpus-v2"],
      installs: "14.2K",
      license: "Apache-2.0",
      opennessTier: "L3 Fully Open",
      audit: [
        { key: "code", label: "Source code", score: 100, status: "verified", evidence: "Workflow logic, schemas, and install scripts are public.", detail: "Builders can audit every check the skill performs before trusting it in a release pipeline." },
        { key: "spec", label: "Skill spec", score: 98, status: "verified", evidence: "Manifest, capability map, and input-output contract are versioned.", detail: "The skill ships a machine-readable contract for invocation, expected artifacts, and policy checks." },
        { key: "examples", label: "Examples", score: 96, status: "verified", evidence: "Includes sample release bundles and passing/failing audit runs.", detail: "Maintainers can replay the same examples locally to validate behavior across updates." },
        { key: "license", label: "Licensing", score: 100, status: "verified", evidence: "Permissive code license with separate example-data terms.", detail: "Code, fixtures, and generated outputs are clearly licensed instead of bundled under one vague label." },
        { key: "reproducibility", label: "Reproducibility", score: 93, status: "reviewed", evidence: "Skill runs produce stable audit outputs from the same submission manifest and evidence set.", detail: "Release operators get deterministic review summaries, expected warnings, and example traces." }
      ],
      quickstart: [
        "git clone https://example.com/open-frontier-labs/release-readiness-auditor",
        "cd release-readiness-auditor && npm install",
        "npx auditor run --manifest manifests/atlas-7b-instruct.json"
      ],
      capabilities: [
        "Checks code, data, weight, and license completeness before publish",
        "Produces machine-readable pass/fail summaries for review dashboards",
        "Bundles replayable fixtures for policy and release-regression testing"
      ],
      governance: [
        { label: "Approval policy", value: "Every rule change requires fixture updates and before/after output review." },
        { label: "Failure mode", value: "Soft-fails missing evidence and emits explicit next-action guidance for operators." },
        { label: "Community model", value: "External maintainers can propose new checks with documented policy rationale." }
      ],
      artifacts: [
        { name: "skill-manifest.json", type: "manifest", size: "18 KB", description: "Entry points, permissions, and config contract." },
        { name: "fixtures/open-release-bundle", type: "examples", size: "3.2 MB", description: "Replayable passing release bundle used in CI." },
        { name: "reports/sample-audit.json", type: "output", size: "11 KB", description: "Reference audit output for diff-based verification." }
      ],
      examples: [
        { title: "Pre-publish audit", scenario: "Run before publishing a new text model to catch missing artifacts.", command: "npx auditor run --manifest manifests/atlas-7b-instruct.json", outcome: "Generates a structured audit summary with required blockers and recommended follow-up." },
        { title: "Regression check in CI", scenario: "Validate that rule changes do not silently weaken openness requirements.", command: "npm test -- fixtures/open-release-bundle", outcome: "Diffs the latest output against committed policy snapshots." }
      ],
      changelog: "Initial database-backed published skill version.",
      publishedAt: new Date("2026-03-08T00:00:00.000Z"),
      createdAt: new Date("2026-03-05T00:00:00.000Z"),
      updatedAt: new Date("2026-03-08T00:00:00.000Z")
    },
    {
      organizationSlug: "commons-compute",
      createdByEmail: "ops@commonscompute.example",
      slug: "multilingual-eval-orchestrator",
      version: "0.9.5",
      name: "Multilingual Eval Orchestrator",
      summary: "Reusable evaluation skill that runs transparent multilingual benchmark suites and publishes reproducible traces for open model releases.",
      description:
        "Multilingual Eval Orchestrator standardizes capability benchmarking across text and code releases. It connects open harnesses, prompt sets, and reporting templates into one repeatable skill package.",
      categories: ["Evaluation", "Benchmarks"],
      runtimes: ["Python", "Codex CLI"],
      supportedModels: ["atlas-7b-instruct", "polaris-code-15b", "orion-vlm-9b"],
      relatedDatasets: ["atlas-corpus-v2", "forge-stack-open"],
      installs: "9.6K",
      license: "Apache-2.0 + CC-BY-4.0 eval prompts",
      opennessTier: "L3 Fully Open",
      audit: [
        { key: "code", label: "Harness code", score: 100, status: "verified", evidence: "Runner, prompt templates, metric adapters, and aggregation logic are published.", detail: "Every benchmark step is inspectable and patchable by the community." },
        { key: "data", label: "Prompt and task assets", score: 94, status: "verified", evidence: "Prompt packs and evaluation splits are openly licensed with lineage notes.", detail: "Users can recreate the exact task assets used for every reported score." },
        { key: "spec", label: "Reporting schema", score: 96, status: "verified", evidence: "Score output schemas and environment hashes are documented.", detail: "Result bundles can be replayed or compared without reverse-engineering private formats." },
        { key: "license", label: "Licensing", score: 98, status: "verified", evidence: "Separates code, prompt, and report-example licensing cleanly.", detail: "Adopters know what they can run, modify, or redistribute in the workflow." },
        { key: "reproducibility", label: "Run replay", score: 95, status: "verified", evidence: "Publishes sample traces, seeds, and environment metadata for public reruns.", detail: "Third parties can reproduce benchmark deltas and compare output variance." }
      ],
      quickstart: [
        "git clone https://example.com/commons-compute/multilingual-eval-orchestrator",
        "cd multilingual-eval-orchestrator && pip install -r requirements.txt",
        "python -m eval_orchestrator run --model atlas-7b-instruct --suite multilingual-chat-v1"
      ],
      capabilities: [
        "Runs multilingual benchmark suites with portable trace export",
        "Compares open model releases under the same prompt assets",
        "Publishes leaderboard-ready summaries with environment metadata"
      ],
      governance: [
        { label: "Leaderboard policy", value: "Scores are accepted only when raw traces and environment hashes are attached." },
        { label: "Prompt updates", value: "Prompt packs are versioned and changelogged to avoid silent leaderboard drift." },
        { label: "Community review", value: "New tasks require a reproducibility note and openly licensed example run." }
      ],
      artifacts: [
        { name: "suites/multilingual-chat-v1.yaml", type: "suite", size: "24 KB", description: "Versioned suite definition for multilingual chat evaluation." },
        { name: "traces/sample-run.jsonl", type: "trace", size: "8.6 MB", description: "Example trace bundle with prompts, outputs, and metrics." },
        { name: "reports/summary-schema.json", type: "schema", size: "9 KB", description: "Schema for portable result exports." }
      ],
      examples: [
        { title: "Public benchmark run", scenario: "Generate reproducible traces before posting a new model score.", command: "python -m eval_orchestrator run --model atlas-7b-instruct --suite multilingual-chat-v1", outcome: "Writes portable JSON summaries and raw trace bundles for public verification." },
        { title: "Cross-model comparison", scenario: "Compare two open models with the exact same prompt assets.", command: "python -m eval_orchestrator compare --left atlas-7b-instruct --right polaris-code-15b", outcome: "Produces diff tables with variance notes and run metadata." }
      ],
      changelog: "Initial database-backed published skill version.",
      publishedAt: new Date("2026-03-06T00:00:00.000Z"),
      createdAt: new Date("2026-03-02T00:00:00.000Z"),
      updatedAt: new Date("2026-03-06T00:00:00.000Z")
    },
    {
      organizationSlug: "open-vision-guild",
      createdByEmail: "submissions@openvision.example",
      slug: "dataset-lineage-keeper",
      version: "2.1.1",
      name: "Dataset Lineage Keeper",
      summary: "Open-source skill for dataset lineage tracking, takedown propagation, and manifest integrity across multimodal releases.",
      description:
        "Dataset Lineage Keeper helps organizations publish reusable lineage maps for open datasets and keep downstream packs synchronized when assets are removed, corrected, or relicensed.",
      categories: ["Data Ops", "Governance"],
      runtimes: ["TypeScript", "Python"],
      supportedModels: ["orion-vlm-9b"],
      relatedDatasets: ["vision-dialogue-open"],
      installs: "6.1K",
      license: "MIT + CC-BY-4.0 examples",
      opennessTier: "L3 Fully Open",
      audit: [
        { key: "code", label: "Pipeline code", score: 100, status: "verified", evidence: "Manifest builders, lineage validators, and takedown propagation jobs are public.", detail: "Teams can inspect how lineage graphs and takedown cascades are computed." },
        { key: "data", label: "Lineage assets", score: 95, status: "verified", evidence: "Example manifests, source attribution tables, and takedown fixtures are released.", detail: "Community maintainers can test policy changes against real lineage examples." },
        { key: "spec", label: "Manifest schema", score: 97, status: "verified", evidence: "Manifest schema and validation rules are versioned.", detail: "Downstream tooling can rely on stable dataset lineage contracts." },
        { key: "license", label: "Asset licensing", score: 94, status: "reviewed", evidence: "Separates code license from example asset bundles and attribution tables.", detail: "Users can adopt the tooling without inheriting unrelated asset restrictions." },
        { key: "reproducibility", label: "Propagation replay", score: 92, status: "reviewed", evidence: "Replay logs show which samples were removed and why across derived packs.", detail: "Operators can verify that downstream training packs match the published takedown state." }
      ],
      quickstart: [
        "git clone https://example.com/open-vision-guild/dataset-lineage-keeper",
        "cd dataset-lineage-keeper && npm install",
        "npm run lineage:build -- manifests/vision-dialogue-open.json"
      ],
      capabilities: [
        "Builds lineage manifests and derived-pack dependency maps",
        "Replays takedown propagation into downstream dataset slices",
        "Exports public audit logs for dataset governance and trust reports"
      ],
      governance: [
        { label: "Takedown policy", value: "Every asset removal generates a replayable propagation log and reviewer note." },
        { label: "Attribution policy", value: "Manifest rows retain upstream license and source attribution through every derived pack." },
        { label: "Community input", value: "External users can file lineage corrections with reproducer fixtures." }
      ],
      artifacts: [
        { name: "schemas/lineage-manifest.json", type: "schema", size: "12 KB", description: "Schema for open lineage manifests and derived-pack references." },
        { name: "logs/takedown-replay.ndjson", type: "log", size: "1.8 MB", description: "Replayable takedown propagation log for sample dataset revisions." },
        { name: "examples/vision-dialogue-open", type: "fixture", size: "6.4 MB", description: "Example dataset manifest and lineage bundle." }
      ],
      examples: [
        { title: "Lineage graph refresh", scenario: "Rebuild lineage metadata after a new dataset revision lands.", command: "npm run lineage:build -- manifests/vision-dialogue-open.json", outcome: "Outputs an updated graph with source provenance and derived-pack edges." },
        { title: "Takedown replay", scenario: "Verify that a removed asset disappears from every downstream pack.", command: "python scripts/replay_takedown.py --manifest manifests/vision-dialogue-open.json --asset asset-1042", outcome: "Produces a before/after propagation log for reviewer verification." }
      ],
      changelog: "Initial database-backed published skill version.",
      publishedAt: new Date("2026-03-04T00:00:00.000Z"),
      createdAt: new Date("2026-03-01T00:00:00.000Z"),
      updatedAt: new Date("2026-03-04T00:00:00.000Z")
    }
  ];

  for (const input of skillResourceInputs) {
    await seedSkillResource(input, organizations, usersByEmail);
  }


  const deploymentDestinationInputs = [
    {
      organizationSlug: "open-frontier-labs",
      createdByEmail: "release@openfrontier.example",
      name: "Atlas staging GPU",
      kind: "docker_compose",
      host: "gpu-staging.openfrontier.internal",
      sshPort: 22,
      remoteUser: "ubuntu",
      remotePath: "/srv/open-model-hub/atlas-staging",
      environment: "staging",
      region: "us-west",
      gpuClass: "A100 80GB",
      notes: "Shared staging box for API bring-up and product QA.",
      isPrimary: true
    },
    {
      organizationSlug: "commons-compute",
      createdByEmail: "ops@commonscompute.example",
      name: "Polaris nightly compose",
      kind: "ssh",
      host: "nightly-gpu.commonscompute.internal",
      sshPort: 2222,
      remoteUser: "deploy",
      remotePath: "/srv/open-model-hub/polaris-nightly",
      environment: "nightly",
      region: "us-central",
      gpuClass: "H100 80GB",
      notes: "Nightly eval handoff target for transparent code model runs.",
      isPrimary: true
    },
    {
      organizationSlug: "open-vision-guild",
      createdByEmail: "submissions@openvision.example",
      name: "Vision production service",
      kind: "systemd",
      host: "vlm-prod.openvision.internal",
      sshPort: 22,
      remoteUser: "svc-openvision",
      remotePath: "/srv/open-model-hub/orion-prod",
      environment: "production",
      region: "eu-west",
      gpuClass: "L40S 48GB",
      notes: "Persistent Linux service target for multimodal runtime availability.",
      isPrimary: true
    }
  ];

  const seededDestinations = {};
  for (const input of deploymentDestinationInputs) {
    const destination = await seedDeploymentDestination(input, organizations, usersByEmail);
    seededDestinations[`${input.organizationSlug}:${input.name}`] = destination;
  }

  const deploymentRunInputs = [
    {
      organizationSlug: "open-frontier-labs",
      requestedByEmail: "release@openfrontier.example",
      destinationName: "Atlas staging GPU",
      title: "Atlas 7B Instruct + multilingual eval → Atlas staging GPU",
      status: DeploymentRunStatus.succeeded,
      adapterLabel: "Docker Compose handoff",
      stackApiPath: "/api/deployments/stack?model=atlas-7b-instruct&modelPreset=single-node-api&skill=multilingual-eval-orchestrator&skillPreset=ci-gate",
      launchCommand:
        "REMOTE_HOST=gpu-staging.openfrontier.internal REMOTE_USER=ubuntu REMOTE_PORT=22 REMOTE_PATH=/srv/open-model-hub/atlas-staging bash stacks/atlas-7b-instruct/targets/ssh/deploy.remote.sh",
      commandPreview:
        "REMOTE_HOST=gpu-staging.openfrontier.internal REMOTE_USER=ubuntu REMOTE_PORT=22 REMOTE_PATH=/srv/open-model-hub/atlas-staging bash stacks/atlas-7b-instruct/targets/ssh/deploy.remote.sh",
      summary: "Atlas staging stack passed smoke tests and the multilingual evaluation gate.",
      logExcerpt: "[smoke] /health returned 200\n[verify] multilingual skill bundle completed with no drift",
      modelSlug: "atlas-7b-instruct",
      modelPresetId: "single-node-api",
      skillSlug: "multilingual-eval-orchestrator",
      skillPresetId: "ci-gate",
      createdAt: new Date(now - 1000 * 60 * 60 * 36),
      updatedAt: new Date(now - 1000 * 60 * 60 * 35),
      startedAt: new Date(now - 1000 * 60 * 60 * 35.9),
      finishedAt: new Date(now - 1000 * 60 * 60 * 35.2),
      lastHeartbeatAt: new Date(now - 1000 * 60 * 60 * 35.3)
    },
    {
      organizationSlug: "open-frontier-labs",
      requestedByEmail: "release@openfrontier.example",
      title: "Atlas 7B Instruct → Shell quickstart",
      status: DeploymentRunStatus.queued,
      adapterLabel: "Shell quickstart",
      stackApiPath: "/api/deployments/stack?model=atlas-7b-instruct&modelPreset=workstation",
      launchCommand:
        "tar -xf atlas-7b-instruct-deployment.tar && cd atlas-7b-instruct-deployment && make -f atlas-7b-instruct/deploy/Makefile preflight && make -f atlas-7b-instruct/deploy/Makefile up",
      commandPreview:
        "tar -xf atlas-7b-instruct-deployment.tar && cd atlas-7b-instruct-deployment && make -f atlas-7b-instruct/deploy/Makefile up",
      summary: "Queued for a fast local smoke run before the next remote promotion.",
      modelSlug: "atlas-7b-instruct",
      modelPresetId: "workstation",
      createdAt: new Date(now - 1000 * 60 * 80),
      updatedAt: new Date(now - 1000 * 60 * 55)
    },
    {
      organizationSlug: "commons-compute",
      requestedByEmail: "ops@commonscompute.example",
      destinationName: "Polaris nightly compose",
      title: "Polaris Code 15B + secure code review → Polaris nightly compose",
      status: DeploymentRunStatus.failed,
      adapterLabel: "SSH handoff",
      stackApiPath: "/api/deployments/stack?model=polaris-code-15b&modelPreset=compose-stack&skill=secure-code-review-bot&skillPreset=local-run",
      launchCommand:
        "REMOTE_HOST=nightly-gpu.commonscompute.internal REMOTE_USER=deploy REMOTE_PORT=2222 REMOTE_PATH=/srv/open-model-hub/polaris-nightly bash stacks/polaris-code-15b/targets/ssh/deploy.remote.sh",
      commandPreview:
        "REMOTE_HOST=nightly-gpu.commonscompute.internal REMOTE_USER=deploy REMOTE_PORT=2222 REMOTE_PATH=/srv/open-model-hub/polaris-nightly bash stacks/polaris-code-15b/targets/ssh/deploy.remote.sh",
      summary: "Nightly handoff failed during remote compose bootstrap.",
      logExcerpt: "docker compose up returned exit code 1 after the model volume mount check failed",
      modelSlug: "polaris-code-15b",
      modelPresetId: "compose-stack",
      skillSlug: "secure-code-review-bot",
      skillPresetId: "local-run",
      createdAt: new Date(now - 1000 * 60 * 60 * 18),
      updatedAt: new Date(now - 1000 * 60 * 60 * 17.5),
      startedAt: new Date(now - 1000 * 60 * 60 * 17.9),
      finishedAt: new Date(now - 1000 * 60 * 60 * 17.6),
      lastHeartbeatAt: new Date(now - 1000 * 60 * 60 * 17.7)
    }
  ];

  for (const input of deploymentRunInputs) {
    await seedDeploymentRun(input, organizations, usersByEmail, seededDestinations);
  }

  const providerInputs = [
    {
      slug: "reviewer-console",
      name: "Reviewer Console SSO",
      kind: "mock_oidc",
      summary: "Staged OIDC provider for internal reviewer sign-in.",
      buttonLabel: "Continue with Reviewer Console",
      clientId: "reviewer-console-local",
      scopes: "openid profile email",
      enabled: true
    },
    {
      slug: "frontier-sso",
      name: "Open Frontier SSO",
      kind: "mock_oidc",
      summary: "Workspace SSO for release managers at Open Frontier Labs.",
      buttonLabel: "Continue with Frontier SSO",
      clientId: "frontier-local",
      scopes: "openid profile email groups",
      enabled: true,
      organizationSlug: "open-frontier-labs"
    },
    {
      slug: "commons-sso",
      name: "Commons Compute Access",
      kind: "mock_oidc",
      summary: "Staged workforce identity provider for Commons Compute.",
      buttonLabel: "Continue with Commons Access",
      clientId: "commons-local",
      scopes: "openid profile email groups",
      enabled: true,
      organizationSlug: "commons-compute"
    },
    {
      slug: "vision-sso",
      name: "Vision Guild Identity",
      kind: "mock_oidc",
      summary: "Linked org identity for multimodal dataset publishers.",
      buttonLabel: "Continue with Vision Guild",
      clientId: "vision-local",
      scopes: "openid profile email groups",
      enabled: true,
      organizationSlug: "open-vision-guild"
    }
  ];

  const inviteInputs = [
    {
      token: "invite-frontier-release-ops",
      organizationSlug: "open-frontier-labs",
      invitedByEmail: "release@openfrontier.example",
      email: "ops-lead@openfrontier.example",
      name: "Elliot Wu",
      title: "Release operations lead",
      note: "Needs workspace access to coordinate evidence uploads and report publication handoff.",
      status: OrganizationInviteStatus.pending,
      createdAt: new Date(Date.now() - 1000 * 60 * 90),
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7)
    },
    {
      token: "invite-commons-compliance",
      organizationSlug: "commons-compute",
      invitedByEmail: "ops@commonscompute.example",
      email: "compliance@commonscompute.example",
      name: "Riley Shaw",
      title: "Compliance liaison",
      note: "Joins workspace reviews when model cards or takedown notes need legal signoff.",
      status: OrganizationInviteStatus.revoked,
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 30),
      updatedAt: new Date(Date.now() - 1000 * 60 * 60 * 24),
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 2)
    },
    {
      token: "invite-vision-publisher",
      organizationSlug: "open-vision-guild",
      invitedByEmail: "submissions@openvision.example",
      email: "publisher@openvision.example",
      name: "Tara Singh",
      title: "Dataset publishing operator",
      note: "Accepted invite for local workspace publishing operations.",
      status: OrganizationInviteStatus.accepted,
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 48),
      expiresAt: new Date(Date.now() - 1000 * 60 * 60 * 24),
      acceptedAt: new Date(Date.now() - 1000 * 60 * 60 * 36)
    }
  ];

  for (const input of inviteInputs) {
    await seedOrganizationInvite(input, organizations, usersByEmail);
  }

  const providers = {};
  for (const input of providerInputs) {
    const provider = await seedIdentityProvider(input, organizations);
    providers[input.slug] = provider;
  }

  const oauthAccounts = [
    {
      providerSlug: "reviewer-console",
      providerAccountId: "maya-reviewer",
      email: "maya@reviewer-console.local",
      displayName: "Maya Chen",
      userEmail: "maya@openmodelhub.local"
    },
    {
      providerSlug: "reviewer-console",
      providerAccountId: "jon-reviewer",
      email: "jon@reviewer-console.local",
      displayName: "Jon Park",
      userEmail: "jon@openmodelhub.local"
    },
    {
      providerSlug: "reviewer-console",
      providerAccountId: "sasha-reviewer",
      email: "sasha@reviewer-console.local",
      displayName: "Sasha Gomez",
      userEmail: "sasha@openmodelhub.local"
    },
    {
      providerSlug: "frontier-sso",
      providerAccountId: "ada-frontier",
      email: "release@openfrontier.example",
      displayName: "Ada Lin",
      userEmail: "release@openfrontier.example"
    },
    {
      providerSlug: "commons-sso",
      providerAccountId: "nico-commons",
      email: "ops@commonscompute.example",
      displayName: "Nico Park",
      userEmail: "ops@commonscompute.example"
    },
    {
      providerSlug: "vision-sso",
      providerAccountId: "lina-vision",
      email: "submissions@openvision.example",
      displayName: "Lina Costa",
      userEmail: "submissions@openvision.example"
    }
  ];

  for (const input of oauthAccounts) {
    await seedOAuthAccount(input, providers, usersByEmail);
  }

  await prisma.notificationPreference.createMany({
    data: [
      {
        userId: usersByEmail["maya@openmodelhub.local"].id,
        eventType: "background_job_failed",
        inAppEnabled: true,
        emailEnabled: true
      },
      {
        userId: usersByEmail["maya@openmodelhub.local"].id,
        eventType: "background_job_completed",
        inAppEnabled: true,
        emailEnabled: false
      },
      {
        userId: usersByEmail["jon@openmodelhub.local"].id,
        eventType: "reviewer_assigned",
        inAppEnabled: true,
        emailEnabled: true
      },
      {
        userId: usersByEmail["release@openfrontier.example"].id,
        eventType: "report_published",
        inAppEnabled: true,
        emailEnabled: true
      },
      {
        userId: usersByEmail["submissions@openvision.example"].id,
        eventType: "assignment_reminder",
        inAppEnabled: true,
        emailEnabled: true
      }
    ]
  });

  const publishedBy = usersByEmail["maya@openmodelhub.local"];
  const polarisReviewerRunbook = await createLocalArtifact(
    {
      artifactId: "seed-polaris-review-runbook",
      submissionKey: "polaris-code-15b-tool-use",
      label: "Reviewer runbook",
      artifactType: "evidence",
      fileName: "review-runbook.md",
      mimeType: "text/markdown",
      uploadedByEmail: "ops@commonscompute.example",
      content: `
# Polaris review runbook

- verify repository mirrors and commit provenance
- rerun tool-use benchmark harness with published prompts
- spot-check excluded repositories against allowlist policy
- confirm weight shards match the release manifest checksums
`
    },
    usersByEmail
  );
  const visionTakedownLog = await createLocalArtifact(
    {
      artifactId: "seed-vision-takedown-log",
      submissionKey: "vision-dialogue-open-2026-02",
      label: "Takedown propagation log",
      artifactType: "logs",
      fileName: "takedown-propagation.json",
      mimeType: "application/json",
      uploadedByEmail: "submissions@openvision.example",
      content: JSON.stringify(
        {
          generatedAt: "2026-03-07T11:00:00Z",
          removedAssets: 12,
          propagationWindowMinutes: 17,
          evidence: [
            "s3://vision-dialogue-open/audit/removals-2026-03-07.csv",
            "s3://vision-dialogue-open/audit/vector-index-prune.log"
          ]
        },
        null,
        2
      )
    },
    usersByEmail
  );

  const atlas = await seedSubmission(
    {
      organizationSlug: "open-frontier-labs",
      submission: {
        releaseType: "model",
        status: "approved",
        reportVisibility: ReportVisibility.public,
        releaseName: "Atlas 7B Instruct v1.2",
        slug: "atlas-7b-instruct-v1-2",
        summary: "Production release for enterprise copilots with full code, data, and weights disclosures.",
        repositoryUrl: "https://example.com/open-frontier/atlas",
        dataUrl: "https://example.com/open-frontier/atlas-corpus-v2",
        weightsUrl: "https://example.com/open-frontier/atlas-weights",
        licenseCode: "Apache-2.0",
        licenseData: "ODC-By-1.0",
        licenseWeights: "Apache-2.0",
        reproducibilityNotes: "Training recipes, tokenizer diffs, evaluation prompts, and cluster manifests are published and were replayed during review.",
        evidenceNotes: "Final release package includes calibration traces and multilingual safety annotations.",
        submitterName: "Ada Lin",
        contactEmail: "release@openfrontier.example",
        reviewStartedAt: new Date("2026-03-03T08:00:00Z"),
        reviewedAt: new Date("2026-03-04T16:00:00Z"),
        reportPublishedAt: new Date("2026-03-05T09:30:00Z"),
        reportPublisherId: publishedBy.id
      },
      artifacts: [
        { label: "Repository", artifactType: "code", url: "https://example.com/open-frontier/atlas" },
        { label: "Training data", artifactType: "data", url: "https://example.com/open-frontier/atlas-corpus-v2" },
        { label: "Weights", artifactType: "weights", url: "https://example.com/open-frontier/atlas-weights" },
        { label: "Benchmark report", artifactType: "benchmark", url: "https://example.com/open-frontier/atlas-benchmarks" }
      ],
      reviewEvents: [
        { actor: "system", eventType: "submitted", note: "Submission received and checks started." },
        { actor: "Maya Chen", eventType: "reviewer_assigned", note: "Maya Chen was assigned with a 72h SLA." },
        { actor: "Maya Chen", eventType: "in_review", note: "License bundle verified and artifact checksums matched." },
        { actor: "Maya Chen", eventType: "approved", note: "Approved for L3 fully open listing after reproducibility review." },
        { actor: "Maya Chen", eventType: "report_published", note: "Publishing the report because evidence and licensing checks are complete." }
      ],
      assignments: [
        {
          reviewerEmail: "maya@openmodelhub.local",
          assignedByEmail: "maya@openmodelhub.local",
          dueAt: new Date(now - 1000 * 60 * 60 * 24),
          completedAt: new Date("2026-03-04T16:00:00Z")
        }
      ]
    },
    organizations,
    usersByEmail
  );

  const polaris = await seedSubmission(
    {
      organizationSlug: "commons-compute",
      submission: {
        releaseType: "model",
        status: "in_review",
        reportVisibility: ReportVisibility.public,
        releaseName: "Polaris Code 15B Tool-Use",
        slug: "polaris-code-15b-tool-use",
        summary: "Code model submission with full repo lineage, issue data, and benchmark harness disclosures.",
        repositoryUrl: "https://example.com/commons-compute/polaris-code",
        dataUrl: "https://example.com/commons-compute/forge-stack-open",
        weightsUrl: "https://example.com/commons-compute/polaris-code-weights",
        licenseCode: "Apache-2.0",
        licenseData: "OpenRAIL-Data",
        licenseWeights: "Apache-2.0",
        reproducibilityNotes: "The team published exact infra templates, dependency locks, and third-party rerun traces for pass@1 benchmarks.",
        evidenceNotes: "Pending final human review for excluded repository classes.",
        submitterName: "Nico Park",
        contactEmail: "ops@commonscompute.example",
        reviewStartedAt: new Date("2026-03-06T09:30:00Z"),
        reportPublishedAt: new Date("2026-03-06T10:15:00Z"),
        reportPublisherId: publishedBy.id
      },
      artifacts: [
        { label: "Repository", artifactType: "code", url: "https://example.com/commons-compute/polaris-code" },
        { label: "Open code corpus", artifactType: "data", url: "https://example.com/commons-compute/forge-stack-open" },
        { label: "Weights", artifactType: "weights", url: "https://example.com/commons-compute/polaris-code-weights" },
        { label: "Manifest", artifactType: "manifest", url: "https://example.com/commons-compute/polaris-manifest" },
        polarisReviewerRunbook
      ],
      reviewEvents: [
        { actor: "system", eventType: "submitted", note: "Submission received and checks started." },
        { actor: "Jon Park", eventType: "reviewer_assigned", note: "Jon Park was assigned with a 48h SLA." },
        { actor: "Jon Park", eventType: "in_review", note: "Reviewing source exclusions and malware filtering evidence." },
        { actor: "Maya Chen", eventType: "report_published", note: "Publishing the report while final review is in progress for community transparency." }
      ],
      assignments: [
        {
          reviewerEmail: "jon@openmodelhub.local",
          assignedByEmail: "maya@openmodelhub.local",
          dueAt: new Date(now + 1000 * 60 * 60 * 6)
        }
      ]
    },
    organizations,
    usersByEmail
  );

  const vision = await seedSubmission(
    {
      organizationSlug: "open-vision-guild",
      submission: {
        releaseType: "dataset",
        status: "changes_requested",
        reportVisibility: ReportVisibility.private,
        releaseName: "Vision Dialogue Open 2026-02",
        slug: "vision-dialogue-open-2026-02",
        summary: "Attributed multimodal instruction dataset for charts, OCR, and document understanding.",
        repositoryUrl: "https://example.com/open-vision-guild/vision-dialogue-open-tools",
        dataUrl: "https://example.com/open-vision-guild/vision-dialogue-open",
        weightsUrl: null,
        licenseCode: "Apache-2.0",
        licenseData: "CC-BY-4.0",
        licenseWeights: null,
        reproducibilityNotes: "Dataset recipes, recrawl timestamps, and removal tokens are included, but additional opt-out proof is being requested.",
        evidenceNotes: "Reviewer requested a clearer takedown propagation log.",
        submitterName: "Lina Costa",
        contactEmail: "submissions@openvision.example",
        reviewedAt: new Date("2026-03-07T14:30:00Z")
      },
      artifacts: [
        { label: "Tools repository", artifactType: "code", url: "https://example.com/open-vision-guild/vision-dialogue-open-tools" },
        { label: "Dataset release", artifactType: "data", url: "https://example.com/open-vision-guild/vision-dialogue-open" },
        { label: "Benchmark report", artifactType: "benchmark", url: "https://example.com/open-vision-guild/vision-dialogue-open-benchmarks" },
        visionTakedownLog
      ],
      reviewEvents: [
        { actor: "system", eventType: "submitted", note: "Submission received and checks started." },
        { actor: "Sasha Gomez", eventType: "reviewer_assigned", note: "Sasha Gomez was assigned with a 24h SLA." },
        { actor: "Sasha Gomez", eventType: "changes_requested", note: "Please add a public log showing asset takedown propagation into instruction rows." }
      ],
      assignments: [
        {
          reviewerEmail: "sasha@openmodelhub.local",
          assignedByEmail: "maya@openmodelhub.local",
          dueAt: new Date(now - 1000 * 60 * 60 * 30),
          reminders: [
            {
              reminderKind: ReminderKind.overdue,
              note: "Overdue notice sent to Sasha Gomez after the takedown evidence missed SLA.",
              createdAt: new Date(now - 1000 * 60 * 60 * 18),
              sentAt: new Date(now - 1000 * 60 * 60 * 18),
              actorEmail: "maya@openmodelhub.local"
            }
          ]
        }
      ]
    },
    organizations,
    usersByEmail
  );

  await prisma.notification.createMany({
    data: [
      {
        userId: usersByEmail["jon@openmodelhub.local"].id,
        organizationId: polaris.organizationId,
        submissionId: polaris.id,
        title: "Assignment active on Polaris Code 15B Tool-Use",
        body: "You are the active reviewer and the SLA window is approaching.",
        level: "warning",
        status: NotificationStatus.unread,
        eventType: "reviewer_assigned",
        actionUrl: `/dashboard/${polaris.id}`,
        createdAt: new Date(now - 1000 * 60 * 30)
      },
      {
        userId: usersByEmail["release@openfrontier.example"].id,
        organizationId: atlas.organizationId,
        submissionId: atlas.id,
        title: "Public report published for Atlas 7B Instruct v1.2",
        body: "The reviewer queue published the public trust report.",
        level: "success",
        status: NotificationStatus.unread,
        eventType: "report_published",
        actionUrl: `/dashboard/${atlas.id}`,
        createdAt: new Date(now - 1000 * 60 * 90)
      },
      {
        userId: usersByEmail["submissions@openvision.example"].id,
        organizationId: vision.organizationId,
        submissionId: vision.id,
        title: "Escalation risk on Vision Dialogue Open 2026-02",
        body: "The active review is overdue and may escalate without updated evidence.",
        level: "critical",
        status: NotificationStatus.unread,
        eventType: "assignment_reminder",
        actionUrl: `/dashboard/${vision.id}`,
        createdAt: new Date(now - 1000 * 60 * 45)
      },
      {
        userId: usersByEmail["maya@openmodelhub.local"].id,
        organizationId: organizations["commons-compute"].id,
        title: "Job completed: reminder sweep",
        body: "2 reminders created during the last local queue run.",
        level: "success",
        status: NotificationStatus.read,
        eventType: "background_job_completed",
        actionUrl: "/jobs",
        createdAt: new Date(now - 1000 * 60 * 120),
        readAt: new Date(now - 1000 * 60 * 110)
      }
    ]
  });

  const collectionInputs = [
    {
      slug: "production-open-releases",
      title: "Production-ready open releases",
      summary: "A curated stack of fully open models and operator skills that are already structured for reproducibility and review.",
      description: "Use this collection as the default starting point when you need releases with strong openness evidence, clear governance notes, and reusable review workflows.",
      isFeatured: true,
      ownerEmail: "maya@openmodelhub.local",
      items: [
        {
          resourceType: CatalogResourceType.model,
          resourceSlug: "atlas-7b-instruct",
          note: "Strong bilingual release with complete code, weights, and data evidence."
        },
        {
          resourceType: CatalogResourceType.model,
          resourceSlug: "polaris-code-15b",
          note: "Code-focused open release with published evaluation and artifact evidence."
        },
        {
          resourceType: CatalogResourceType.skill,
          resourceSlug: "release-readiness-auditor",
          note: "Use this skill to operationalize the same openness checks across future releases."
        }
      ]
    },
    {
      slug: "multilingual-eval-stack",
      title: "Multilingual evaluation stack",
      summary: "Resources for teams comparing open multilingual models with transparent benchmark traces.",
      description: "This stack combines a multilingual model, a transparent corpus, and an evaluation skill so teams can compare releases on the same evidence base.",
      isFeatured: true,
      ownerEmail: "jon@openmodelhub.local",
      items: [
        {
          resourceType: CatalogResourceType.model,
          resourceSlug: "atlas-7b-instruct",
          note: "Reference text model for multilingual assistant quality."
        },
        {
          resourceType: CatalogResourceType.dataset,
          resourceSlug: "atlas-corpus-v2",
          note: "Traceable multilingual corpus with provenance and takedown records."
        },
        {
          resourceType: CatalogResourceType.skill,
          resourceSlug: "multilingual-eval-orchestrator",
          note: "Portable benchmark runner with prompt packs and raw traces."
        }
      ]
    },
    {
      slug: "multimodal-governance-kit",
      title: "Multimodal governance kit",
      summary: "A community-maintained set of multimodal resources for lineage tracking, takedowns, and auditable vision releases.",
      description: "Teams building multimodal systems can use this collection to start from attributable datasets, governance-aware skills, and auditable model releases.",
      ownerEmail: "submissions@openvision.example",
      items: [
        {
          resourceType: CatalogResourceType.dataset,
          resourceSlug: "vision-dialogue-open",
          note: "Attributed multimodal dataset with removal and source lineage controls."
        },
        {
          resourceType: CatalogResourceType.model,
          resourceSlug: "orion-vlm-9b",
          note: "Auditable multimodal model tied to open image-text sources."
        },
        {
          resourceType: CatalogResourceType.skill,
          resourceSlug: "dataset-lineage-keeper",
          note: "Tracks lineage and propagates takedowns into derived packs."
        }
      ]
    }
  ];

  const seededCollections = {};

  for (const input of collectionInputs) {
    seededCollections[input.slug] = await seedCollection(input, usersByEmail);
  }

  const discussionInputs = [
    {
      title: "What should count as complete openness evidence for Atlas 7B?",
      body: "I want this thread to capture the minimum evidence package we expect before a multilingual release gets promoted as production-ready. Code, data, weights, and reproducibility all seem mandatory, but should governance notes be enforced as blocking too?",
      resourceType: CatalogResourceType.model,
      resourceSlug: "atlas-7b-instruct",
      authorEmail: "maya@openmodelhub.local",
      createdAt: new Date(now - 1000 * 60 * 60 * 26),
      updatedAt: new Date(now - 1000 * 60 * 60 * 3),
      posts: [
        {
          authorEmail: "release@openfrontier.example",
          body: "Governance notes should be blocking when the release targets public-sector or regulated environments. We have the evidence, but it should be surfaced with the same strictness as code and license checks.",
          createdAt: new Date(now - 1000 * 60 * 60 * 20)
        },
        {
          authorEmail: "jon@openmodelhub.local",
          body: "Agreed. If it changes deployment risk, it belongs in the required package. We should probably encode that into the Release Readiness Auditor policy profiles too.",
          createdAt: new Date(now - 1000 * 60 * 60 * 3)
        }
      ]
    },
    {
      title: "How should we version benchmark prompt packs for multilingual evaluations?",
      body: "The evaluation skill is useful, but prompt drift is still a real problem. I would like a stronger norm around versioning prompt packs, changelogs, and attaching raw traces whenever scores are shared publicly.",
      resourceType: CatalogResourceType.skill,
      resourceSlug: "multilingual-eval-orchestrator",
      authorEmail: "jon@openmodelhub.local",
      createdAt: new Date(now - 1000 * 60 * 60 * 30),
      updatedAt: new Date(now - 1000 * 60 * 90),
      posts: [
        {
          authorEmail: "sasha@openmodelhub.local",
          body: "We should treat prompt packs like versioned datasets. If the pack changes, the leaderboard row should show a different suite version and the trace bundle should point to it directly.",
          createdAt: new Date(now - 1000 * 60 * 60 * 18)
        },
        {
          authorEmail: "ops@commonscompute.example",
          body: "Happy to publish stricter changelogs in the next package release. The current manifest route should probably expose suite compatibility and prompt pack lineage too.",
          createdAt: new Date(now - 1000 * 60 * 90)
        }
      ]
    },
    {
      title: "What is the right takedown replay SLA for multimodal datasets?",
      body: "For lineage-aware dataset operations, I want to compare expectations around how quickly downstream packs should be regenerated after an asset removal or license correction request lands.",
      resourceType: CatalogResourceType.dataset,
      resourceSlug: "vision-dialogue-open",
      authorEmail: "submissions@openvision.example",
      createdAt: new Date(now - 1000 * 60 * 60 * 40),
      updatedAt: new Date(now - 1000 * 60 * 45),
      posts: [
        {
          authorEmail: "sasha@openmodelhub.local",
          body: "For safety-sensitive assets, same-day replay is ideal. For the rest, a public propagation log within 24 hours feels like a reasonable baseline.",
          createdAt: new Date(now - 1000 * 60 * 60 * 22)
        },
        {
          authorEmail: "maya@openmodelhub.local",
          body: "I would encode both an SLA and a verification step. The replay log matters, but downstream pack checksums should also confirm the removal actually propagated.",
          createdAt: new Date(now - 1000 * 60 * 45)
        }
      ]
    }
  ];

  const seededDiscussions = [];

  for (const input of discussionInputs) {
    seededDiscussions.push(await seedDiscussionThread(input, usersByEmail));
  }

  await Promise.all([
    seedFollow(
      {
        userEmail: "maya@openmodelhub.local",
        targetType: FollowTargetType.model,
        targetKey: "atlas-7b-instruct"
      },
      usersByEmail
    ),
    seedFollow(
      {
        userEmail: "maya@openmodelhub.local",
        targetType: FollowTargetType.skill,
        targetKey: "multilingual-eval-orchestrator"
      },
      usersByEmail
    ),
    seedFollow(
      {
        userEmail: "maya@openmodelhub.local",
        targetType: FollowTargetType.collection,
        targetKey: seededCollections["multilingual-eval-stack"].slug
      },
      usersByEmail
    ),
    seedFollow(
      {
        userEmail: "maya@openmodelhub.local",
        targetType: FollowTargetType.discussion,
        targetKey: seededDiscussions[1].id
      },
      usersByEmail
    ),
    seedFollow(
      {
        userEmail: "jon@openmodelhub.local",
        targetType: FollowTargetType.collection,
        targetKey: seededCollections["production-open-releases"].slug
      },
      usersByEmail
    ),
    seedFollow(
      {
        userEmail: "jon@openmodelhub.local",
        targetType: FollowTargetType.discussion,
        targetKey: seededDiscussions[0].id
      },
      usersByEmail
    ),
    seedFollow(
      {
        userEmail: "release@openfrontier.example",
        targetType: FollowTargetType.organization,
        targetKey: "open-frontier-labs"
      },
      usersByEmail
    )
  ]);

  await prisma.backgroundJob.createMany({
    data: [
      {
        jobType: BackgroundJobType.reminder_sweep,
        status: BackgroundJobStatus.queued,
        scopeLabel: "global queue",
        payload: "",
        attempts: 0,
        createdById: usersByEmail["maya@openmodelhub.local"].id,
        scheduledAt: new Date(now - 1000 * 60 * 5),
        createdAt: new Date(now - 1000 * 60 * 5)
      },
      {
        jobType: BackgroundJobType.artifact_reconcile,
        status: BackgroundJobStatus.succeeded,
        scopeLabel: "Commons Compute workspace",
        payload: `organizationSlug=commons-compute`,
        attempts: 1,
        resultSummary: "1 local artifacts verified",
        createdById: usersByEmail["maya@openmodelhub.local"].id,
        organizationId: organizations["commons-compute"].id,
        scheduledAt: new Date(now - 1000 * 60 * 180),
        startedAt: new Date(now - 1000 * 60 * 178),
        finishedAt: new Date(now - 1000 * 60 * 177),
        createdAt: new Date(now - 1000 * 60 * 180)
      },
      {
        jobType: BackgroundJobType.identity_provider_audit,
        status: BackgroundJobStatus.failed,
        scopeLabel: "identity inventory",
        payload: "",
        attempts: 1,
        lastError: "Previous run used an outdated provider schema snapshot.",
        createdById: usersByEmail["maya@openmodelhub.local"].id,
        scheduledAt: new Date(now - 1000 * 60 * 240),
        startedAt: new Date(now - 1000 * 60 * 239),
        finishedAt: new Date(now - 1000 * 60 * 238),
        createdAt: new Date(now - 1000 * 60 * 240)
      }
    ]
  });

  await prisma.jobWorker.createMany({
    data: [
      {
        slug: "global-review-ops",
        label: "Global review ops worker",
        status: WorkerStatus.idle,
        enabled: true,
        scopeLabel: "global queue",
        lastHeartbeatAt: new Date(now - 1000 * 60 * 2),
        lastRunAt: new Date(now - 1000 * 60 * 12),
        lastSummary: "1 jobs scanned · 1 succeeded · 0 failed",
        createdAt: new Date(now - 1000 * 60 * 180),
        updatedAt: new Date(now - 1000 * 60 * 2)
      },
      {
        slug: "commons-compute-queue",
        label: "Commons Compute queue worker",
        status: WorkerStatus.running,
        enabled: true,
        scopeLabel: "Commons Compute workspace",
        lastHeartbeatAt: new Date(now - 1000 * 60),
        lastRunAt: new Date(now - 1000 * 60 * 25),
        lastSummary: "Watching artifact reconcile jobs for Commons Compute.",
        organizationId: organizations["commons-compute"].id,
        createdAt: new Date(now - 1000 * 60 * 160),
        updatedAt: new Date(now - 1000 * 60)
      },
      {
        slug: "vision-escalation-watch",
        label: "Vision escalation watch",
        status: WorkerStatus.offline,
        enabled: false,
        scopeLabel: "Open Vision Guild workspace",
        lastHeartbeatAt: new Date(now - 1000 * 60 * 90),
        lastRunAt: new Date(now - 1000 * 60 * 180),
        lastSummary: "Paused pending refreshed takedown evidence.",
        lastError: "Worker disabled until the multimodal takedown evidence is refreshed.",
        organizationId: organizations["open-vision-guild"].id,
        createdAt: new Date(now - 1000 * 60 * 220),
        updatedAt: new Date(now - 1000 * 60 * 90)
      }
    ]
  });
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
