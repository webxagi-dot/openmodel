-- CreateTable
CREATE TABLE "Organization" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "focus" TEXT,
    "summary" TEXT,
    "contactEmail" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "organizationId" TEXT,
    CONSTRAINT "User_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "OrganizationInvite" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "token" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "title" TEXT,
    "note" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "acceptedAt" DATETIME,
    "organizationId" TEXT NOT NULL,
    "invitedById" TEXT,
    CONSTRAINT "OrganizationInvite_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "OrganizationInvite_invitedById_fkey" FOREIGN KEY ("invitedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "token" TEXT NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" TEXT NOT NULL,
    CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Submission" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "releaseType" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'submitted',
    "reportVisibility" TEXT NOT NULL DEFAULT 'private',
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
    "reviewStartedAt" DATETIME,
    "reviewedAt" DATETIME,
    "reportPublishedAt" DATETIME,
    "reportPublisherId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "organizationId" TEXT NOT NULL,
    CONSTRAINT "Submission_reportPublisherId_fkey" FOREIGN KEY ("reportPublisherId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Submission_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SubmissionArtifact" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "label" TEXT NOT NULL,
    "artifactType" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "fileName" TEXT,
    "mimeType" TEXT,
    "sizeBytes" INTEGER,
    "checksumSha256" TEXT,
    "storagePath" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submissionId" TEXT NOT NULL,
    "uploadedById" TEXT,
    CONSTRAINT "SubmissionArtifact_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "Submission" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "SubmissionArtifact_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ReviewEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "actor" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "note" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submissionId" TEXT NOT NULL,
    CONSTRAINT "ReviewEvent_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "Submission" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ReviewerAssignment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "reviewerId" TEXT NOT NULL,
    "reviewerName" TEXT NOT NULL,
    "reviewerEmail" TEXT,
    "assignedById" TEXT NOT NULL,
    "assignedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dueAt" DATETIME NOT NULL,
    "completedAt" DATETIME,
    "submissionId" TEXT NOT NULL,
    CONSTRAINT "ReviewerAssignment_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ReviewerAssignment_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ReviewerAssignment_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "Submission" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AssignmentReminder" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "reminderKind" TEXT NOT NULL,
    "note" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" DATETIME,
    "assignmentId" TEXT NOT NULL,
    "actorId" TEXT,
    CONSTRAINT "AssignmentReminder_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "ReviewerAssignment" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AssignmentReminder_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "IdentityProvider" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "summary" TEXT,
    "buttonLabel" TEXT,
    "discoveryUrl" TEXT,
    "authorizationUrl" TEXT,
    "tokenUrl" TEXT,
    "userInfoUrl" TEXT,
    "clientId" TEXT,
    "scopes" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "organizationId" TEXT,
    CONSTRAINT "IdentityProvider_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "OAuthAccount" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "providerAccountId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "lastLoginAt" DATETIME,
    "providerId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    CONSTRAINT "OAuthAccount_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "IdentityProvider" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "OAuthAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "level" TEXT NOT NULL DEFAULT 'info',
    "status" TEXT NOT NULL DEFAULT 'unread',
    "eventType" TEXT NOT NULL,
    "actionUrl" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readAt" DATETIME,
    "userId" TEXT NOT NULL,
    "submissionId" TEXT,
    "organizationId" TEXT,
    CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Notification_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "Submission" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Notification_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "NotificationPreference" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "eventType" TEXT NOT NULL,
    "inAppEnabled" BOOLEAN NOT NULL DEFAULT true,
    "emailEnabled" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "userId" TEXT NOT NULL,
    CONSTRAINT "NotificationPreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "BackgroundJob" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "jobType" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "scopeLabel" TEXT,
    "payload" TEXT,
    "resultSummary" TEXT,
    "scheduledAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" DATETIME,
    "finishedAt" DATETIME,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "createdById" TEXT,
    "organizationId" TEXT,
    CONSTRAINT "BackgroundJob_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "BackgroundJob_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "JobWorker" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "slug" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'idle',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "scopeLabel" TEXT,
    "lastHeartbeatAt" DATETIME,
    "lastRunAt" DATETIME,
    "lastSummary" TEXT,
    "lastError" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "organizationId" TEXT,
    CONSTRAINT "JobWorker_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "DeploymentDestination" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "host" TEXT NOT NULL,
    "sshPort" INTEGER NOT NULL DEFAULT 22,
    "remoteUser" TEXT,
    "remotePath" TEXT NOT NULL,
    "environment" TEXT,
    "region" TEXT,
    "gpuClass" TEXT,
    "notes" TEXT,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "healthStatus" TEXT NOT NULL DEFAULT 'unknown',
    "currentReleaseTitle" TEXT,
    "currentRunId" TEXT,
    "lastHealthyRunId" TEXT,
    "lastHealthyAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "organizationId" TEXT NOT NULL,
    "createdById" TEXT,
    CONSTRAINT "DeploymentDestination_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "DeploymentDestination_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "DeploymentRun" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'queued',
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
    "failureCategory" TEXT,
    "healthStatus" TEXT NOT NULL DEFAULT 'unknown',
    "stepTimelineJson" TEXT,
    "rollbackOfRunId" TEXT,
    "requestedById" TEXT,
    "organizationId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "startedAt" DATETIME,
    "finishedAt" DATETIME,
    "lastHeartbeatAt" DATETIME,
    CONSTRAINT "DeploymentRun_destinationId_fkey" FOREIGN KEY ("destinationId") REFERENCES "DeploymentDestination" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "DeploymentRun_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "DeploymentRun_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Resource" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "slug" TEXT NOT NULL,
    "resourceType" TEXT NOT NULL,
    "visibility" TEXT NOT NULL DEFAULT 'private',
    "lifecycleStatus" TEXT NOT NULL DEFAULT 'draft',
    "organizationId" TEXT NOT NULL,
    "currentPublishedVersionId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Resource_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Resource_currentPublishedVersionId_fkey" FOREIGN KEY ("currentPublishedVersionId") REFERENCES "ResourceVersion" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ResourceVersion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "resourceId" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "changelog" TEXT,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "createdById" TEXT,
    "sourceSubmissionId" TEXT,
    "publishedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ResourceVersion_resourceId_fkey" FOREIGN KEY ("resourceId") REFERENCES "Resource" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ResourceVersion_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ResourceVersion_sourceSubmissionId_fkey" FOREIGN KEY ("sourceSubmissionId") REFERENCES "Submission" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ModelVersionProfile" (
    "id" TEXT NOT NULL PRIMARY KEY,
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
    CONSTRAINT "ModelVersionProfile_resourceVersionId_fkey" FOREIGN KEY ("resourceVersionId") REFERENCES "ResourceVersion" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "DatasetVersionProfile" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "resourceVersionId" TEXT NOT NULL,
    "size" TEXT NOT NULL,
    "license" TEXT NOT NULL,
    "documentationScore" INTEGER NOT NULL,
    "provenance" TEXT NOT NULL,
    "modalitiesJson" TEXT NOT NULL,
    "domainsJson" TEXT NOT NULL,
    "governanceJson" TEXT NOT NULL,
    CONSTRAINT "DatasetVersionProfile_resourceVersionId_fkey" FOREIGN KEY ("resourceVersionId") REFERENCES "ResourceVersion" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SkillVersionProfile" (
    "id" TEXT NOT NULL PRIMARY KEY,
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
    CONSTRAINT "SkillVersionProfile_resourceVersionId_fkey" FOREIGN KEY ("resourceVersionId") REFERENCES "ResourceVersion" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Follow" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetKey" TEXT NOT NULL,
    CONSTRAINT "Follow_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Collection" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "description" TEXT,
    "isFeatured" BOOLEAN NOT NULL DEFAULT false,
    "isPublic" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "ownerId" TEXT NOT NULL,
    CONSTRAINT "Collection_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "CollectionItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "note" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "collectionId" TEXT NOT NULL,
    "resourceType" TEXT NOT NULL,
    "resourceSlug" TEXT NOT NULL,
    CONSTRAINT "CollectionItem_collectionId_fkey" FOREIGN KEY ("collectionId") REFERENCES "Collection" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "DiscussionThread" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "resourceType" TEXT NOT NULL,
    "resourceSlug" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "createdById" TEXT NOT NULL,
    CONSTRAINT "DiscussionThread_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "DiscussionPost" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "body" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "threadId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    CONSTRAINT "DiscussionPost_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "DiscussionThread" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "DiscussionPost_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AuditEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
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
    "metadataJson" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuditEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "AuditEvent_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE SET NULL ON UPDATE CASCADE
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
CREATE INDEX "DiscussionThread_createdById_createdAt_idx" ON "DiscussionThread"("createdById", "createdAt");

-- CreateIndex
CREATE INDEX "DiscussionPost_threadId_createdAt_idx" ON "DiscussionPost"("threadId", "createdAt");

-- CreateIndex
CREATE INDEX "DiscussionPost_authorId_createdAt_idx" ON "DiscussionPost"("authorId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditEvent_createdAt_idx" ON "AuditEvent"("createdAt");

-- CreateIndex
CREATE INDEX "AuditEvent_action_createdAt_idx" ON "AuditEvent"("action", "createdAt");

-- CreateIndex
CREATE INDEX "AuditEvent_category_createdAt_idx" ON "AuditEvent"("category", "createdAt");

-- CreateIndex
CREATE INDEX "AuditEvent_actorId_createdAt_idx" ON "AuditEvent"("actorId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditEvent_organizationId_createdAt_idx" ON "AuditEvent"("organizationId", "createdAt");

