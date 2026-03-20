-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "ReleaseType" AS ENUM ('model', 'dataset', 'skill');

-- CreateEnum
CREATE TYPE "SubmissionStatus" AS ENUM ('draft', 'submitted', 'in_review', 'changes_requested', 'approved', 'rejected');

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('reviewer', 'org_admin');

-- CreateEnum
CREATE TYPE "ReportVisibility" AS ENUM ('private', 'public');

-- CreateEnum
CREATE TYPE "ReminderKind" AS ENUM ('due_soon', 'overdue', 'escalated');

-- CreateEnum
CREATE TYPE "NotificationLevel" AS ENUM ('info', 'success', 'warning', 'critical');

-- CreateEnum
CREATE TYPE "NotificationStatus" AS ENUM ('unread', 'read', 'archived');

-- CreateEnum
CREATE TYPE "BackgroundJobType" AS ENUM ('reminder_sweep', 'artifact_reconcile', 'identity_provider_audit', 'audit_retention');

-- CreateEnum
CREATE TYPE "BackgroundJobStatus" AS ENUM ('queued', 'running', 'succeeded', 'failed', 'canceled');

-- CreateEnum
CREATE TYPE "BackgroundJobAttemptOutcome" AS ENUM ('succeeded', 'failed', 'timed_out', 'canceled', 'retried', 'stale_requeued', 'stale_failed');

-- CreateEnum
CREATE TYPE "IdentityProviderKind" AS ENUM ('mock_oidc', 'oidc', 'saml');

-- CreateEnum
CREATE TYPE "WorkerStatus" AS ENUM ('idle', 'running', 'offline');

-- CreateEnum
CREATE TYPE "OrganizationInviteStatus" AS ENUM ('pending', 'accepted', 'revoked');

-- CreateEnum
CREATE TYPE "CatalogResourceType" AS ENUM ('model', 'dataset', 'skill', 'organization');

-- CreateEnum
CREATE TYPE "FollowTargetType" AS ENUM ('model', 'dataset', 'skill', 'organization', 'collection', 'discussion');

-- CreateEnum
CREATE TYPE "DeploymentDestinationKind" AS ENUM ('ssh', 'docker_compose', 'systemd');

-- CreateEnum
CREATE TYPE "DeploymentRunStatus" AS ENUM ('queued', 'preparing', 'running', 'verifying', 'succeeded', 'failed', 'canceled', 'rollback_running', 'rolled_back');

-- CreateEnum
CREATE TYPE "DeploymentHealthState" AS ENUM ('unknown', 'healthy', 'degraded', 'unhealthy', 'drifted');

-- CreateEnum
CREATE TYPE "DeploymentFailureCategory" AS ENUM ('credentials_error', 'network_error', 'artifact_missing', 'env_invalid', 'remote_dependency_missing', 'bootstrap_failed', 'healthcheck_failed', 'verification_failed', 'canceled', 'rollback');

-- CreateEnum
CREATE TYPE "ResourceVisibility" AS ENUM ('private', 'public', 'unlisted');

-- CreateEnum
CREATE TYPE "ResourceLifecycleStatus" AS ENUM ('draft', 'in_review', 'published', 'archived', 'deprecated', 'takedown');

-- CreateEnum
CREATE TYPE "ResourceVersionStatus" AS ENUM ('draft', 'review_ready', 'approved', 'published', 'rejected', 'archived');

-- CreateTable
CREATE TABLE "Organization" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "focus" TEXT,
    "summary" TEXT,
    "contactEmail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "UserRole" NOT NULL,
    "title" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "organizationId" TEXT,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrganizationInvite" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "title" TEXT,
    "note" TEXT,
    "status" "OrganizationInviteStatus" NOT NULL DEFAULT 'pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "acceptedAt" TIMESTAMP(3),
    "organizationId" TEXT NOT NULL,
    "invitedById" TEXT,

    CONSTRAINT "OrganizationInvite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" TEXT NOT NULL,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Submission" (
    "id" TEXT NOT NULL,
    "releaseType" "ReleaseType" NOT NULL,
    "status" "SubmissionStatus" NOT NULL DEFAULT 'submitted',
    "reportVisibility" "ReportVisibility" NOT NULL DEFAULT 'private',
    "releaseName" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "repositoryUrl" TEXT NOT NULL,
    "dataUrl" TEXT NOT NULL,
    "weightsUrl" TEXT,
    "licenseCode" TEXT NOT NULL,
    "licenseData" TEXT NOT NULL,
    "licenseWeights" TEXT,
    "reproducibilityNotes" TEXT NOT NULL,
    "evidenceNotes" TEXT,
    "submitterName" TEXT NOT NULL,
    "contactEmail" TEXT NOT NULL,
    "reviewStartedAt" TIMESTAMP(3),
    "reviewedAt" TIMESTAMP(3),
    "reportPublishedAt" TIMESTAMP(3),
    "reportPublisherId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "organizationId" TEXT NOT NULL,

    CONSTRAINT "Submission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SubmissionArtifact" (
    "id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "artifactType" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "fileName" TEXT,
    "mimeType" TEXT,
    "sizeBytes" INTEGER,
    "checksumSha256" TEXT,
    "storagePath" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submissionId" TEXT NOT NULL,
    "uploadedById" TEXT,

    CONSTRAINT "SubmissionArtifact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReviewEvent" (
    "id" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "note" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submissionId" TEXT NOT NULL,

    CONSTRAINT "ReviewEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReviewerAssignment" (
    "id" TEXT NOT NULL,
    "reviewerId" TEXT NOT NULL,
    "reviewerName" TEXT NOT NULL,
    "reviewerEmail" TEXT,
    "assignedById" TEXT NOT NULL,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dueAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),
    "submissionId" TEXT NOT NULL,

    CONSTRAINT "ReviewerAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssignmentReminder" (
    "id" TEXT NOT NULL,
    "reminderKind" "ReminderKind" NOT NULL,
    "note" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMP(3),
    "assignmentId" TEXT NOT NULL,
    "actorId" TEXT,

    CONSTRAINT "AssignmentReminder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IdentityProvider" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "IdentityProviderKind" NOT NULL,
    "summary" TEXT,
    "buttonLabel" TEXT,
    "discoveryUrl" TEXT,
    "authorizationUrl" TEXT,
    "tokenUrl" TEXT,
    "userInfoUrl" TEXT,
    "clientId" TEXT,
    "scopes" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "organizationId" TEXT,

    CONSTRAINT "IdentityProvider_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OAuthAccount" (
    "id" TEXT NOT NULL,
    "providerAccountId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "lastLoginAt" TIMESTAMP(3),
    "providerId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "OAuthAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "level" "NotificationLevel" NOT NULL DEFAULT 'info',
    "status" "NotificationStatus" NOT NULL DEFAULT 'unread',
    "eventType" TEXT NOT NULL,
    "actionUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readAt" TIMESTAMP(3),
    "userId" TEXT NOT NULL,
    "submissionId" TEXT,
    "organizationId" TEXT,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NotificationPreference" (
    "id" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "inAppEnabled" BOOLEAN NOT NULL DEFAULT true,
    "emailEnabled" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "NotificationPreference_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BackgroundJob" (
    "id" TEXT NOT NULL,
    "jobType" "BackgroundJobType" NOT NULL,
    "status" "BackgroundJobStatus" NOT NULL DEFAULT 'queued',
    "scopeLabel" TEXT,
    "payload" TEXT,
    "resultSummary" TEXT,
    "scheduledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "cancelRequestedAt" TIMESTAMP(3),
    "cancellationReason" TEXT,
    "canceledAt" TIMESTAMP(3),
    "canceledById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,
    "organizationId" TEXT,

    CONSTRAINT "BackgroundJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BackgroundJobAttempt" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "attemptNumber" INTEGER NOT NULL,
    "outcome" "BackgroundJobAttemptOutcome" NOT NULL,
    "summary" TEXT,
    "errorSummary" TEXT,
    "retryScheduledAt" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3) NOT NULL,
    "finishedAt" TIMESTAMP(3) NOT NULL,
    "durationMs" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BackgroundJobAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobWorker" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "status" "WorkerStatus" NOT NULL DEFAULT 'idle',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "scopeLabel" TEXT,
    "lastHeartbeatAt" TIMESTAMP(3),
    "lastRunAt" TIMESTAMP(3),
    "lastSummary" TEXT,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "organizationId" TEXT,

    CONSTRAINT "JobWorker_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeploymentDestination" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "DeploymentDestinationKind" NOT NULL,
    "host" TEXT NOT NULL,
    "sshPort" INTEGER NOT NULL DEFAULT 22,
    "remoteUser" TEXT,
    "remotePath" TEXT NOT NULL,
    "environment" TEXT,
    "region" TEXT,
    "gpuClass" TEXT,
    "notes" TEXT,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "healthStatus" "DeploymentHealthState" NOT NULL DEFAULT 'unknown',
    "currentReleaseTitle" TEXT,
    "currentRunId" TEXT,
    "lastHealthyRunId" TEXT,
    "lastHealthyAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "organizationId" TEXT NOT NULL,
    "createdById" TEXT,

    CONSTRAINT "DeploymentDestination_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeploymentRun" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "status" "DeploymentRunStatus" NOT NULL DEFAULT 'queued',
    "adapterLabel" TEXT NOT NULL,
    "stackApiPath" TEXT NOT NULL,
    "launchCommand" TEXT NOT NULL,
    "commandPreview" TEXT,
    "summary" TEXT,
    "logExcerpt" TEXT,
    "modelSlug" TEXT NOT NULL,
    "modelPresetId" TEXT NOT NULL,
    "skillSlug" TEXT,
    "skillPresetId" TEXT,
    "destinationId" TEXT,
    "destinationSnapshot" TEXT,
    "currentStep" TEXT,
    "failureCategory" "DeploymentFailureCategory",
    "healthStatus" "DeploymentHealthState" NOT NULL DEFAULT 'unknown',
    "stepTimelineJson" TEXT,
    "rollbackOfRunId" TEXT,
    "requestedById" TEXT,
    "organizationId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "lastHeartbeatAt" TIMESTAMP(3),

    CONSTRAINT "DeploymentRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Resource" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "resourceType" "CatalogResourceType" NOT NULL,
    "visibility" "ResourceVisibility" NOT NULL DEFAULT 'private',
    "lifecycleStatus" "ResourceLifecycleStatus" NOT NULL DEFAULT 'draft',
    "organizationId" TEXT NOT NULL,
    "currentPublishedVersionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Resource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ResourceVersion" (
    "id" TEXT NOT NULL,
    "resourceId" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "changelog" TEXT,
    "status" "ResourceVersionStatus" NOT NULL DEFAULT 'draft',
    "createdById" TEXT,
    "sourceSubmissionId" TEXT,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ResourceVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ModelVersionProfile" (
    "id" TEXT NOT NULL,
    "resourceVersionId" TEXT NOT NULL,
    "params" TEXT NOT NULL,
    "contextWindow" TEXT NOT NULL,
    "downloads" TEXT NOT NULL,
    "license" TEXT NOT NULL,
    "opennessTier" TEXT NOT NULL,
    "modalitiesJson" TEXT NOT NULL,
    "tasksJson" TEXT NOT NULL,
    "datasetsJson" TEXT NOT NULL,
    "regionsJson" TEXT NOT NULL,
    "highlightsJson" TEXT NOT NULL,
    "auditJson" TEXT NOT NULL,
    "evaluationsJson" TEXT NOT NULL,
    "trainingRecipeJson" TEXT NOT NULL,
    "governanceJson" TEXT NOT NULL,
    "artifactsJson" TEXT NOT NULL,

    CONSTRAINT "ModelVersionProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DatasetVersionProfile" (
    "id" TEXT NOT NULL,
    "resourceVersionId" TEXT NOT NULL,
    "size" TEXT NOT NULL,
    "license" TEXT NOT NULL,
    "documentationScore" INTEGER NOT NULL,
    "provenance" TEXT NOT NULL,
    "modalitiesJson" TEXT NOT NULL,
    "domainsJson" TEXT NOT NULL,
    "governanceJson" TEXT NOT NULL,

    CONSTRAINT "DatasetVersionProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SkillVersionProfile" (
    "id" TEXT NOT NULL,
    "resourceVersionId" TEXT NOT NULL,
    "installs" TEXT NOT NULL,
    "license" TEXT NOT NULL,
    "opennessTier" TEXT NOT NULL,
    "categoriesJson" TEXT NOT NULL,
    "runtimesJson" TEXT NOT NULL,
    "supportedModelsJson" TEXT NOT NULL,
    "relatedDatasetsJson" TEXT NOT NULL,
    "auditJson" TEXT NOT NULL,
    "quickstartJson" TEXT NOT NULL,
    "capabilitiesJson" TEXT NOT NULL,
    "governanceJson" TEXT NOT NULL,
    "artifactsJson" TEXT NOT NULL,
    "examplesJson" TEXT NOT NULL,

    CONSTRAINT "SkillVersionProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Follow" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" TEXT NOT NULL,
    "targetType" "FollowTargetType" NOT NULL,
    "targetKey" TEXT NOT NULL,

    CONSTRAINT "Follow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Collection" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "description" TEXT,
    "isFeatured" BOOLEAN NOT NULL DEFAULT false,
    "featuredAt" TIMESTAMP(3),
    "isPublic" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "ownerId" TEXT NOT NULL,

    CONSTRAINT "Collection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CollectionItem" (
    "id" TEXT NOT NULL,
    "note" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "collectionId" TEXT NOT NULL,
    "resourceType" "CatalogResourceType" NOT NULL,
    "resourceSlug" TEXT NOT NULL,

    CONSTRAINT "CollectionItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DiscussionThread" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "resourceType" "CatalogResourceType" NOT NULL,
    "resourceSlug" TEXT NOT NULL,
    "isPinned" BOOLEAN NOT NULL DEFAULT false,
    "pinnedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT NOT NULL,

    CONSTRAINT "DiscussionThread_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DiscussionPost" (
    "id" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "threadId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,

    CONSTRAINT "DiscussionPost_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditEvent" (
    "id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "targetType" TEXT,
    "targetId" TEXT,
    "targetLabel" TEXT,
    "actorId" TEXT,
    "organizationId" TEXT,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "requestId" TEXT,
    "metadataJson" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Organization_slug_key" ON "Organization"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_role_organizationId_idx" ON "User"("role", "organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "OrganizationInvite_token_key" ON "OrganizationInvite"("token");

-- CreateIndex
CREATE INDEX "OrganizationInvite_organizationId_status_createdAt_idx" ON "OrganizationInvite"("organizationId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "OrganizationInvite_email_createdAt_idx" ON "OrganizationInvite"("email", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Session_token_key" ON "Session"("token");

-- CreateIndex
CREATE INDEX "Session_userId_expiresAt_idx" ON "Session"("userId", "expiresAt");

-- CreateIndex
CREATE INDEX "Submission_status_createdAt_idx" ON "Submission"("status", "createdAt");

-- CreateIndex
CREATE INDEX "Submission_reportVisibility_updatedAt_idx" ON "Submission"("reportVisibility", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Submission_organizationId_slug_key" ON "Submission"("organizationId", "slug");

-- CreateIndex
CREATE INDEX "SubmissionArtifact_submissionId_idx" ON "SubmissionArtifact"("submissionId");

-- CreateIndex
CREATE INDEX "SubmissionArtifact_uploadedById_createdAt_idx" ON "SubmissionArtifact"("uploadedById", "createdAt");

-- CreateIndex
CREATE INDEX "ReviewEvent_submissionId_createdAt_idx" ON "ReviewEvent"("submissionId", "createdAt");

-- CreateIndex
CREATE INDEX "ReviewerAssignment_reviewerId_assignedAt_idx" ON "ReviewerAssignment"("reviewerId", "assignedAt");

-- CreateIndex
CREATE INDEX "ReviewerAssignment_submissionId_assignedAt_idx" ON "ReviewerAssignment"("submissionId", "assignedAt");

-- CreateIndex
CREATE INDEX "ReviewerAssignment_dueAt_idx" ON "ReviewerAssignment"("dueAt");

-- CreateIndex
CREATE UNIQUE INDEX "ReviewerAssignment_submissionId_reviewerId_key" ON "ReviewerAssignment"("submissionId", "reviewerId");

-- CreateIndex
CREATE INDEX "AssignmentReminder_assignmentId_createdAt_idx" ON "AssignmentReminder"("assignmentId", "createdAt");

-- CreateIndex
CREATE INDEX "AssignmentReminder_reminderKind_createdAt_idx" ON "AssignmentReminder"("reminderKind", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "IdentityProvider_slug_key" ON "IdentityProvider"("slug");

-- CreateIndex
CREATE INDEX "IdentityProvider_enabled_organizationId_idx" ON "IdentityProvider"("enabled", "organizationId");

-- CreateIndex
CREATE INDEX "OAuthAccount_userId_createdAt_idx" ON "OAuthAccount"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "OAuthAccount_providerId_providerAccountId_key" ON "OAuthAccount"("providerId", "providerAccountId");

-- CreateIndex
CREATE INDEX "Notification_userId_status_createdAt_idx" ON "Notification"("userId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "Notification_organizationId_createdAt_idx" ON "Notification"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "Notification_submissionId_createdAt_idx" ON "Notification"("submissionId", "createdAt");

-- CreateIndex
CREATE INDEX "NotificationPreference_userId_updatedAt_idx" ON "NotificationPreference"("userId", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "NotificationPreference_userId_eventType_key" ON "NotificationPreference"("userId", "eventType");

-- CreateIndex
CREATE INDEX "BackgroundJob_status_scheduledAt_idx" ON "BackgroundJob"("status", "scheduledAt");

-- CreateIndex
CREATE INDEX "BackgroundJob_organizationId_createdAt_idx" ON "BackgroundJob"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "BackgroundJob_cancelRequestedAt_status_idx" ON "BackgroundJob"("cancelRequestedAt", "status");

-- CreateIndex
CREATE INDEX "BackgroundJobAttempt_jobId_attemptNumber_idx" ON "BackgroundJobAttempt"("jobId", "attemptNumber");

-- CreateIndex
CREATE INDEX "BackgroundJobAttempt_outcome_createdAt_idx" ON "BackgroundJobAttempt"("outcome", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "JobWorker_slug_key" ON "JobWorker"("slug");

-- CreateIndex
CREATE INDEX "JobWorker_enabled_updatedAt_idx" ON "JobWorker"("enabled", "updatedAt");

-- CreateIndex
CREATE INDEX "JobWorker_organizationId_updatedAt_idx" ON "JobWorker"("organizationId", "updatedAt");

-- CreateIndex
CREATE INDEX "DeploymentDestination_organizationId_kind_createdAt_idx" ON "DeploymentDestination"("organizationId", "kind", "createdAt");

-- CreateIndex
CREATE INDEX "DeploymentDestination_organizationId_isPrimary_updatedAt_idx" ON "DeploymentDestination"("organizationId", "isPrimary", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "DeploymentDestination_organizationId_name_key" ON "DeploymentDestination"("organizationId", "name");

-- CreateIndex
CREATE INDEX "DeploymentRun_organizationId_status_updatedAt_idx" ON "DeploymentRun"("organizationId", "status", "updatedAt");

-- CreateIndex
CREATE INDEX "DeploymentRun_destinationId_updatedAt_idx" ON "DeploymentRun"("destinationId", "updatedAt");

-- CreateIndex
CREATE INDEX "DeploymentRun_requestedById_createdAt_idx" ON "DeploymentRun"("requestedById", "createdAt");

-- CreateIndex
CREATE INDEX "Resource_organizationId_resourceType_updatedAt_idx" ON "Resource"("organizationId", "resourceType", "updatedAt");

-- CreateIndex
CREATE INDEX "Resource_visibility_lifecycleStatus_updatedAt_idx" ON "Resource"("visibility", "lifecycleStatus", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Resource_resourceType_slug_key" ON "Resource"("resourceType", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "ResourceVersion_sourceSubmissionId_key" ON "ResourceVersion"("sourceSubmissionId");

-- CreateIndex
CREATE INDEX "ResourceVersion_resourceId_status_updatedAt_idx" ON "ResourceVersion"("resourceId", "status", "updatedAt");

-- CreateIndex
CREATE INDEX "ResourceVersion_createdById_updatedAt_idx" ON "ResourceVersion"("createdById", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "ResourceVersion_resourceId_version_key" ON "ResourceVersion"("resourceId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "ModelVersionProfile_resourceVersionId_key" ON "ModelVersionProfile"("resourceVersionId");

-- CreateIndex
CREATE UNIQUE INDEX "DatasetVersionProfile_resourceVersionId_key" ON "DatasetVersionProfile"("resourceVersionId");

-- CreateIndex
CREATE UNIQUE INDEX "SkillVersionProfile_resourceVersionId_key" ON "SkillVersionProfile"("resourceVersionId");

-- CreateIndex
CREATE INDEX "Follow_userId_createdAt_idx" ON "Follow"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Follow_targetType_targetKey_createdAt_idx" ON "Follow"("targetType", "targetKey", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Follow_userId_targetType_targetKey_key" ON "Follow"("userId", "targetType", "targetKey");

-- CreateIndex
CREATE UNIQUE INDEX "Collection_slug_key" ON "Collection"("slug");

-- CreateIndex
CREATE INDEX "Collection_isPublic_updatedAt_idx" ON "Collection"("isPublic", "updatedAt");

-- CreateIndex
CREATE INDEX "Collection_isFeatured_featuredAt_updatedAt_idx" ON "Collection"("isFeatured", "featuredAt", "updatedAt");

-- CreateIndex
CREATE INDEX "Collection_ownerId_updatedAt_idx" ON "Collection"("ownerId", "updatedAt");

-- CreateIndex
CREATE INDEX "CollectionItem_resourceType_resourceSlug_sortOrder_idx" ON "CollectionItem"("resourceType", "resourceSlug", "sortOrder");

-- CreateIndex
CREATE INDEX "CollectionItem_collectionId_sortOrder_idx" ON "CollectionItem"("collectionId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "CollectionItem_collectionId_resourceType_resourceSlug_key" ON "CollectionItem"("collectionId", "resourceType", "resourceSlug");

-- CreateIndex
CREATE INDEX "DiscussionThread_resourceType_resourceSlug_updatedAt_idx" ON "DiscussionThread"("resourceType", "resourceSlug", "updatedAt");

-- CreateIndex
CREATE INDEX "DiscussionThread_isPinned_pinnedAt_updatedAt_idx" ON "DiscussionThread"("isPinned", "pinnedAt", "updatedAt");

-- CreateIndex
CREATE INDEX "DiscussionThread_createdById_createdAt_idx" ON "DiscussionThread"("createdById", "createdAt");

-- CreateIndex
CREATE INDEX "DiscussionPost_threadId_createdAt_idx" ON "DiscussionPost"("threadId", "createdAt");

-- CreateIndex
CREATE INDEX "DiscussionPost_authorId_createdAt_idx" ON "DiscussionPost"("authorId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditEvent_createdAt_idx" ON "AuditEvent"("createdAt");

-- CreateIndex
CREATE INDEX "AuditEvent_requestId_createdAt_idx" ON "AuditEvent"("requestId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditEvent_action_createdAt_idx" ON "AuditEvent"("action", "createdAt");

-- CreateIndex
CREATE INDEX "AuditEvent_category_createdAt_idx" ON "AuditEvent"("category", "createdAt");

-- CreateIndex
CREATE INDEX "AuditEvent_actorId_createdAt_idx" ON "AuditEvent"("actorId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditEvent_organizationId_createdAt_idx" ON "AuditEvent"("organizationId", "createdAt");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationInvite" ADD CONSTRAINT "OrganizationInvite_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationInvite" ADD CONSTRAINT "OrganizationInvite_invitedById_fkey" FOREIGN KEY ("invitedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Submission" ADD CONSTRAINT "Submission_reportPublisherId_fkey" FOREIGN KEY ("reportPublisherId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Submission" ADD CONSTRAINT "Submission_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubmissionArtifact" ADD CONSTRAINT "SubmissionArtifact_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "Submission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubmissionArtifact" ADD CONSTRAINT "SubmissionArtifact_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewEvent" ADD CONSTRAINT "ReviewEvent_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "Submission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewerAssignment" ADD CONSTRAINT "ReviewerAssignment_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewerAssignment" ADD CONSTRAINT "ReviewerAssignment_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewerAssignment" ADD CONSTRAINT "ReviewerAssignment_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "Submission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssignmentReminder" ADD CONSTRAINT "AssignmentReminder_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "ReviewerAssignment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssignmentReminder" ADD CONSTRAINT "AssignmentReminder_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IdentityProvider" ADD CONSTRAINT "IdentityProvider_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OAuthAccount" ADD CONSTRAINT "OAuthAccount_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "IdentityProvider"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OAuthAccount" ADD CONSTRAINT "OAuthAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "Submission"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotificationPreference" ADD CONSTRAINT "NotificationPreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BackgroundJob" ADD CONSTRAINT "BackgroundJob_canceledById_fkey" FOREIGN KEY ("canceledById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BackgroundJob" ADD CONSTRAINT "BackgroundJob_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BackgroundJob" ADD CONSTRAINT "BackgroundJob_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BackgroundJobAttempt" ADD CONSTRAINT "BackgroundJobAttempt_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "BackgroundJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobWorker" ADD CONSTRAINT "JobWorker_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeploymentDestination" ADD CONSTRAINT "DeploymentDestination_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeploymentDestination" ADD CONSTRAINT "DeploymentDestination_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeploymentRun" ADD CONSTRAINT "DeploymentRun_destinationId_fkey" FOREIGN KEY ("destinationId") REFERENCES "DeploymentDestination"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeploymentRun" ADD CONSTRAINT "DeploymentRun_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeploymentRun" ADD CONSTRAINT "DeploymentRun_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Resource" ADD CONSTRAINT "Resource_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Resource" ADD CONSTRAINT "Resource_currentPublishedVersionId_fkey" FOREIGN KEY ("currentPublishedVersionId") REFERENCES "ResourceVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResourceVersion" ADD CONSTRAINT "ResourceVersion_resourceId_fkey" FOREIGN KEY ("resourceId") REFERENCES "Resource"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResourceVersion" ADD CONSTRAINT "ResourceVersion_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResourceVersion" ADD CONSTRAINT "ResourceVersion_sourceSubmissionId_fkey" FOREIGN KEY ("sourceSubmissionId") REFERENCES "Submission"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ModelVersionProfile" ADD CONSTRAINT "ModelVersionProfile_resourceVersionId_fkey" FOREIGN KEY ("resourceVersionId") REFERENCES "ResourceVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DatasetVersionProfile" ADD CONSTRAINT "DatasetVersionProfile_resourceVersionId_fkey" FOREIGN KEY ("resourceVersionId") REFERENCES "ResourceVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SkillVersionProfile" ADD CONSTRAINT "SkillVersionProfile_resourceVersionId_fkey" FOREIGN KEY ("resourceVersionId") REFERENCES "ResourceVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Follow" ADD CONSTRAINT "Follow_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Collection" ADD CONSTRAINT "Collection_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CollectionItem" ADD CONSTRAINT "CollectionItem_collectionId_fkey" FOREIGN KEY ("collectionId") REFERENCES "Collection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiscussionThread" ADD CONSTRAINT "DiscussionThread_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiscussionPost" ADD CONSTRAINT "DiscussionPost_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "DiscussionThread"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiscussionPost" ADD CONSTRAINT "DiscussionPost_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;
