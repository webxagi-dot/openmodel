import { z } from "zod";

import { notificationEventTypes } from "@/lib/notification-events";

export const submissionStatuses = [
  "draft",
  "submitted",
  "in_review",
  "changes_requested",
  "approved",
  "rejected"
] as const;

export const releaseTypes = ["model", "dataset", "skill"] as const;
export const reportVisibilityOptions = ["private", "public"] as const;
export const reviewerSlaOptions = [24, 48, 72, 168] as const;
export const artifactTypeOptions = [
  "code",
  "data",
  "weights",
  "manifest",
  "benchmark",
  "evidence",
  "card",
  "license",
  "logs",
  "other"
] as const;
export const notificationStatusOptions = ["read", "archived"] as const;
export const backgroundJobTypeOptions = [
  "reminder_sweep",
  "artifact_reconcile",
  "identity_provider_audit",
  "audit_retention"
] as const;
export const deploymentDestinationKindOptions = ["ssh", "docker_compose", "systemd"] as const;
export const deploymentRunStatusOptions = ["queued", "preparing", "running", "verifying", "succeeded", "failed", "canceled", "rollback_running", "rolled_back"] as const;
export const deploymentFailureCategoryOptions = ["credentials_error", "network_error", "artifact_missing", "env_invalid", "remote_dependency_missing", "bootstrap_failed", "healthcheck_failed", "verification_failed", "canceled", "rollback"] as const;

const optionalText = z
  .string()
  .trim()
  .optional()
  .transform((value) => value || undefined);

const optionalUrl = z
  .string()
  .trim()
  .optional()
  .transform((value) => value || undefined)
  .refine((value) => !value || /^https?:\/\//.test(value), "Enter a valid URL");

const optionalOrganizationSlug = z
  .string()
  .trim()
  .optional()
  .transform((value) => value || undefined)
  .refine(
    (value) => !value || /^[a-z0-9-]+$/.test(value),
    "Use lowercase letters, numbers, and hyphens"
  );

export const submissionSchema = z
  .object({
    releaseType: z.enum(releaseTypes),
    releaseName: z.string().trim().min(3, "Release name is required"),
    slug: z
      .string()
      .trim()
      .min(3, "Slug is required")
      .regex(/^[a-z0-9-]+$/, "Use lowercase letters, numbers, and hyphens"),
    organizationName: z.string().trim().min(2, "Organization name is required"),
    organizationSlug: z
      .string()
      .trim()
      .min(2, "Organization slug is required")
      .regex(/^[a-z0-9-]+$/, "Use lowercase letters, numbers, and hyphens"),
    submitterName: z.string().trim().min(2, "Submitter name is required"),
    contactEmail: z.string().trim().email("Enter a valid email"),
    summary: z.string().trim().min(30, "Summary should be at least 30 characters"),
    repositoryUrl: z.string().trim().url("Enter a valid repository URL"),
    dataUrl: z.string().trim().url("Enter a valid data URL"),
    weightsUrl: optionalUrl,
    licenseCode: z.string().trim().min(2, "Code license is required"),
    licenseData: z.string().trim().min(2, "Data license is required"),
    licenseWeights: z.string().trim().optional().transform((value) => value || undefined),
    reproducibilityNotes: z
      .string()
      .trim()
      .min(40, "Reproducibility notes should be at least 40 characters"),
    evidenceNotes: z.string().trim().optional().transform((value) => value || undefined),
    artifactManifestUrl: optionalUrl,
    benchmarkReportUrl: optionalUrl
  })
  .superRefine((value, context) => {
    if (value.releaseType === "model" && !value.weightsUrl) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Model submissions must include a weights URL",
        path: ["weightsUrl"]
      });
    }

    if (value.releaseType === "model" && !value.licenseWeights) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Model submissions must include a weights license",
        path: ["licenseWeights"]
      });
    }

    if (value.releaseType === "skill" && !value.artifactManifestUrl) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Skill submissions must include a skill manifest URL",
        path: ["artifactManifestUrl"]
      });
    }
  });

export const reviewUpdateSchema = z.object({
  status: z.enum(submissionStatuses),
  actorId: z.string().trim().min(2, "Actor is required"),
  note: z.string().trim().min(8, "Review note should be at least 8 characters")
});

export const reviewerAssignmentSchema = z.object({
  reviewerId: z.string().trim().min(2, "Reviewer is required"),
  actorId: z.string().trim().min(2, "Actor is required"),
  slaHours: z
    .coerce.number()
    .refine(
      (value) => reviewerSlaOptions.includes(value as (typeof reviewerSlaOptions)[number]),
      "Unsupported SLA target"
    )
});

export const reportPublicationSchema = z.object({
  visibility: z.enum(reportVisibilityOptions),
  actorId: z.string().trim().min(2, "Actor is required"),
  note: z.string().trim().min(8, "Publication note should be at least 8 characters")
});

export const artifactUploadSchema = z.object({
  label: z.string().trim().min(2, "Artifact label is required").max(80, "Artifact label is too long"),
  artifactType: z.enum(artifactTypeOptions)
});


const optionalMimeType = z
  .string()
  .trim()
  .max(160, "MIME type is too long")
  .optional()
  .transform((value) => value || undefined);

const optionalChecksumSha256 = z
  .string()
  .trim()
  .toLowerCase()
  .optional()
  .transform((value) => value || undefined)
  .refine((value) => !value || /^[a-f0-9]{64}$/.test(value), "Checksum must be a 64-character sha256 hex string");

export const artifactDirectUploadInitSchema = artifactUploadSchema.extend({
  fileName: z.string().trim().min(1, "File name is required").max(255, "File name is too long"),
  mimeType: optionalMimeType,
  sizeBytes: z.coerce.number().int().min(1, "Artifact file is empty").max(25 * 1024 * 1024, "Artifact file must be 25 MB or smaller"),
  checksumSha256: optionalChecksumSha256
});

export const artifactDirectUploadCompleteSchema = artifactDirectUploadInitSchema.extend({
  artifactId: z.string().trim().min(8, "Artifact id is required").max(191, "Artifact id is too long"),
  storagePath: z.string().trim().min(3, "Storage path is required").max(512, "Storage path is too long"),
  uploadId: z.string().trim().min(8, "Upload id is required").max(512, "Upload id is too long"),
  parts: z.array(z.object({
    partNumber: z.coerce.number().int().min(1).max(10000),
    eTag: z.string().trim().min(3, "ETag is required").max(512, "ETag is too long")
  })).min(1, "At least one uploaded part is required")
});

export const artifactDirectUploadAbortSchema = z.object({
  artifactId: z.string().trim().min(8, "Artifact id is required").max(191, "Artifact id is too long"),
  fileName: z.string().trim().min(1, "File name is required").max(255, "File name is too long"),
  storagePath: z.string().trim().min(3, "Storage path is required").max(512, "Storage path is too long"),
  uploadId: z.string().trim().min(8, "Upload id is required").max(512, "Upload id is too long")
});

export const reminderSweepSchema = z.object({
  organizationSlug: optionalOrganizationSlug
});

export const notificationUpdateSchema = z.object({
  status: z.enum(notificationStatusOptions)
});

export const notificationPreferenceSchema = z.object({
  eventType: z.enum(notificationEventTypes),
  inAppEnabled: z.boolean(),
  emailEnabled: z.boolean()
});

export const notificationPreferenceBatchSchema = z.object({
  preferences: z.array(notificationPreferenceSchema).min(1).max(notificationEventTypes.length)
});

export const backgroundJobCreateSchema = z.object({
  jobType: z.enum(backgroundJobTypeOptions),
  organizationSlug: optionalOrganizationSlug
});

export const backgroundJobRunSchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(20).optional().default(10),
    scope: z.enum(["all", "global", "organization"] as const).optional().default("all"),
    organizationSlug: optionalOrganizationSlug
  })
  .superRefine((value, context) => {
    if (value.scope === "organization" && !value.organizationSlug) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Organization scope requires an organization slug",
        path: ["organizationSlug"]
      });
    }
  });

export const workerHeartbeatSchema = z.object({
  summary: z.string().trim().max(160, "Summary is too long").optional().transform((value) => value || undefined)
});

export const workerRunSchema = z.object({
  limit: z.coerce.number().int().min(1).max(20).optional().default(10)
});

export const deploymentDestinationSchema = z.object({
  name: z.string().trim().min(2, "Destination name is required").max(80, "Name is too long"),
  kind: z.enum(deploymentDestinationKindOptions),
  host: z
    .string()
    .trim()
    .min(2, "Host is required")
    .max(120, "Host is too long")
    .regex(/^[a-zA-Z0-9._-]+$/, "Use a hostname, IP address, or internal DNS name"),
  sshPort: z.coerce.number().int().min(1, "Port must be at least 1").max(65535, "Port must be below 65536").default(22),
  remoteUser: z.string().trim().max(80, "Remote user is too long").optional().transform((value) => value || undefined),
  remotePath: z
    .string()
    .trim()
    .min(2, "Remote path is required")
    .max(160, "Remote path is too long")
    .refine((value) => value.startsWith("/"), "Use an absolute remote path"),
  environment: z.string().trim().max(80, "Environment is too long").optional().transform((value) => value || undefined),
  region: z.string().trim().max(80, "Region is too long").optional().transform((value) => value || undefined),
  gpuClass: z.string().trim().max(80, "GPU class is too long").optional().transform((value) => value || undefined),
  notes: z.string().trim().max(240, "Notes are too long").optional().transform((value) => value || undefined),
  isPrimary: z.boolean().default(false)
});

export const deploymentRunCreateSchema = z
  .object({
    modelSlug: z
      .string()
      .trim()
      .min(2, "Model is required")
      .regex(/^[a-z0-9-]+$/, "Use lowercase letters, numbers, and hyphens"),
    modelPresetId: z.string().trim().min(2, "Model preset is required").max(80, "Model preset is too long"),
    skillSlug: z
      .string()
      .trim()
      .optional()
      .transform((value) => value || undefined)
      .refine((value) => !value || /^[a-z0-9-]+$/.test(value), "Use lowercase letters, numbers, and hyphens"),
    skillPresetId: z.string().trim().max(80, "Skill preset is too long").optional().transform((value) => value || undefined),
    destinationId: z.string().trim().max(80, "Destination is too long").optional().transform((value) => value || undefined),
    executeNow: z.boolean().optional().default(false)
  })
  .superRefine((value, context) => {
    if (!value.skillSlug && value.skillPresetId) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Choose a skill before selecting a skill preset",
        path: ["skillPresetId"]
      });
    }
  });

export const deploymentRunUpdateSchema = z.object({
  status: z.enum(deploymentRunStatusOptions),
  summary: z.string().trim().max(240, "Summary is too long").optional().transform((value) => value || undefined),
  logExcerpt: z.string().trim().max(2000, "Log excerpt is too long").optional().transform((value) => value || undefined),
  failureCategory: z.enum(deploymentFailureCategoryOptions).optional()
});

export const organizationInviteCreateSchema = z.object({
  email: z.string().trim().email("Enter a valid email"),
  name: z.string().trim().max(80, "Name is too long").optional().transform((value) => value || undefined),
  title: z.string().trim().max(80, "Title is too long").optional().transform((value) => value || undefined),
  note: z.string().trim().max(240, "Note is too long").optional().transform((value) => value || undefined),
  expiresInDays: z.coerce.number().int().min(1).max(30).optional().default(7)
});

export const organizationInviteUpdateSchema = z.object({
  status: z.enum(["revoked"] as const)
});

export const identityProviderUpdateSchema = z.object({
  name: z.string().trim().min(2, "Provider name is required").max(80, "Provider name is too long"),
  summary: z.string().trim().max(240, "Summary is too long").optional().transform((value) => value || undefined),
  buttonLabel: z.string().trim().max(80, "Button label is too long").optional().transform((value) => value || undefined),
  clientId: z.string().trim().max(160, "Client ID is too long").optional().transform((value) => value || undefined),
  scopes: z.string().trim().max(200, "Scopes are too long").optional().transform((value) => value || undefined),
  discoveryUrl: optionalUrl,
  authorizationUrl: optionalUrl,
  tokenUrl: optionalUrl,
  userInfoUrl: optionalUrl,
  enabled: z.boolean()
});

export const ssoSessionSchema = z.object({
  providerAccountId: z.string().trim().min(2, "Provider account is required")
});

export const signInSchema = z.object({
  email: z.string().trim().email("Enter a valid email"),
  password: z.string().min(8, "Password must be at least 8 characters")
});

export type SubmissionInput = z.infer<typeof submissionSchema>;
export type ReviewUpdateInput = z.infer<typeof reviewUpdateSchema>;
export type ReviewerAssignmentInput = z.infer<typeof reviewerAssignmentSchema>;
export type ReportPublicationInput = z.infer<typeof reportPublicationSchema>;
export type ArtifactUploadInput = z.infer<typeof artifactUploadSchema>;
export type ArtifactDirectUploadInitInput = z.infer<typeof artifactDirectUploadInitSchema>;
export type ArtifactDirectUploadCompleteInput = z.infer<typeof artifactDirectUploadCompleteSchema>;
export type ArtifactDirectUploadAbortInput = z.infer<typeof artifactDirectUploadAbortSchema>;
export type ReminderSweepInput = z.infer<typeof reminderSweepSchema>;
export type NotificationUpdateInput = z.infer<typeof notificationUpdateSchema>;
export type NotificationPreferenceInput = z.infer<typeof notificationPreferenceSchema>;
export type NotificationPreferenceBatchInput = z.infer<typeof notificationPreferenceBatchSchema>;
export type BackgroundJobCreateInput = z.infer<typeof backgroundJobCreateSchema>;
export type BackgroundJobRunInput = z.infer<typeof backgroundJobRunSchema>;
export type WorkerHeartbeatInput = z.infer<typeof workerHeartbeatSchema>;
export type WorkerRunInput = z.infer<typeof workerRunSchema>;
export type DeploymentRunCreateInput = z.infer<typeof deploymentRunCreateSchema>;
export type DeploymentRunUpdateInput = z.infer<typeof deploymentRunUpdateSchema>;
export type OrganizationInviteCreateInput = z.infer<typeof organizationInviteCreateSchema>;
export type OrganizationInviteUpdateInput = z.infer<typeof organizationInviteUpdateSchema>;
export type IdentityProviderUpdateInput = z.infer<typeof identityProviderUpdateSchema>;
export type SsoSessionInput = z.infer<typeof ssoSessionSchema>;
export type SignInInput = z.infer<typeof signInSchema>;
export type OptionalTextInput = z.infer<typeof optionalText>;

export const catalogResourceTypes = ["model", "dataset", "skill", "organization"] as const;

export const discussionThreadCreateSchema = z.object({
  title: z.string().trim().min(4, "Title should be at least 4 characters").max(120, "Title is too long"),
  body: z.string().trim().min(12, "Discussion body should be at least 12 characters").max(4000, "Discussion body is too long"),
  resourceType: z.enum(catalogResourceTypes),
  resourceSlug: z
    .string()
    .trim()
    .min(2, "Resource slug is required")
    .regex(/^[a-z0-9-]+$/, "Use lowercase letters, numbers, and hyphens")
});

export const discussionPostCreateSchema = z.object({
  body: z.string().trim().min(3, "Reply should be at least 3 characters").max(4000, "Reply is too long")
});

export const discussionThreadModerationSchema = z.object({
  isPinned: z.boolean()
});

export type DiscussionThreadCreateInput = z.infer<typeof discussionThreadCreateSchema>;
export type DiscussionPostCreateInput = z.infer<typeof discussionPostCreateSchema>;
export type DiscussionThreadModerationInput = z.infer<typeof discussionThreadModerationSchema>;


const collectionItemSchema = z.object({
  resourceType: z.enum(catalogResourceTypes),
  resourceSlug: z
    .string()
    .trim()
    .min(2, "Resource slug is required")
    .regex(/^[a-z0-9-]+$/, "Use lowercase letters, numbers, and hyphens"),
  note: z.string().trim().max(240, "Item note is too long").optional().transform((value) => value || undefined)
});

export const collectionCreateSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(3, "Collection slug is required")
    .regex(/^[a-z0-9-]+$/, "Use lowercase letters, numbers, and hyphens"),
  title: z.string().trim().min(4, "Collection title should be at least 4 characters").max(80, "Collection title is too long"),
  summary: z.string().trim().min(20, "Summary should be at least 20 characters").max(220, "Summary is too long"),
  description: z.string().trim().max(2000, "Description is too long").optional().transform((value) => value || undefined),
  isPublic: z.boolean().optional().default(true),
  items: z.array(collectionItemSchema).min(1, "Collections need at least one item").max(12, "Collections can include up to 12 items")
});

export const collectionUpdateSchema = collectionCreateSchema.omit({ slug: true });
export const collectionModerationSchema = z.object({
  isFeatured: z.boolean()
});

export type CollectionCreateInput = z.infer<typeof collectionCreateSchema>;
export type CollectionUpdateInput = z.infer<typeof collectionUpdateSchema>;
export type CollectionModerationInput = z.infer<typeof collectionModerationSchema>;

export const followTargetTypeOptions = ["model", "dataset", "skill", "organization", "collection", "discussion"] as const;

export const followMutationSchema = z.object({
  targetType: z.enum(followTargetTypeOptions),
  targetKey: z
    .string()
    .trim()
    .min(2, "Target key is required")
    .max(120, "Target key is too long")
    .regex(/^[a-z0-9-]+$/, "Use lowercase letters, numbers, and hyphens")
});

export type FollowMutationInput = z.infer<typeof followMutationSchema>;
