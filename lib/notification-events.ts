export const notificationEventTypes = [
  "submission_created",
  "submission_status_updated",
  "reviewer_assigned",
  "report_published",
  "report_hidden",
  "artifact_uploaded",
  "reminder_escalated",
  "assignment_reminder",
  "background_job_completed",
  "background_job_failed",
  "resource_discussion_started",
  "resource_collection_published",
  "collection_updated",
  "discussion_replied"
] as const;

export type NotificationEventType = (typeof notificationEventTypes)[number];

export type NotificationEventConfig = {
  label: string;
  description: string;
  category: string;
  defaultInAppEnabled: boolean;
  defaultEmailEnabled: boolean;
};

export const notificationEventCatalog: Record<NotificationEventType, NotificationEventConfig> = {
  submission_created: {
    label: "New submission intake",
    description: "Alerts operators when a new model or dataset enters review.",
    category: "Review intake",
    defaultInAppEnabled: true,
    defaultEmailEnabled: false
  },
  submission_status_updated: {
    label: "Submission status updates",
    description: "Tracks state changes like in review, approved, rejected, or changes requested.",
    category: "Review workflow",
    defaultInAppEnabled: true,
    defaultEmailEnabled: false
  },
  reviewer_assigned: {
    label: "Reviewer assignment",
    description: "Notifies reviewers and workspace owners when an owner is assigned to a release.",
    category: "Review workflow",
    defaultInAppEnabled: true,
    defaultEmailEnabled: true
  },
  report_published: {
    label: "Report published",
    description: "Signals that a public trust report is now visible to the community.",
    category: "Reports",
    defaultInAppEnabled: true,
    defaultEmailEnabled: true
  },
  report_hidden: {
    label: "Report visibility changes",
    description: "Warns stakeholders when a published report is moved back to private visibility.",
    category: "Reports",
    defaultInAppEnabled: true,
    defaultEmailEnabled: false
  },
  artifact_uploaded: {
    label: "Evidence and artifact uploads",
    description: "Highlights new local artifacts, evidence bundles, and benchmark traces.",
    category: "Artifacts",
    defaultInAppEnabled: true,
    defaultEmailEnabled: false
  },
  reminder_escalated: {
    label: "Escalations",
    description: "Flags overdue reviews that require operator intervention.",
    category: "SLA operations",
    defaultInAppEnabled: true,
    defaultEmailEnabled: true
  },
  assignment_reminder: {
    label: "SLA reminders",
    description: "Sends due soon, overdue, and escalated review reminders.",
    category: "SLA operations",
    defaultInAppEnabled: true,
    defaultEmailEnabled: true
  },
  background_job_completed: {
    label: "Background job success",
    description: "Confirms local queue operations like sweeps and reconciliations finished cleanly.",
    category: "Platform ops",
    defaultInAppEnabled: true,
    defaultEmailEnabled: false
  },
  background_job_failed: {
    label: "Background job failures",
    description: "Escalates local worker or queue failures that need manual intervention.",
    category: "Platform ops",
    defaultInAppEnabled: true,
    defaultEmailEnabled: true
  },
  resource_discussion_started: {
    label: "New discussions on followed resources",
    description: "Notifies you when someone opens a public discussion around a model, dataset, skill, or organization you follow.",
    category: "Community",
    defaultInAppEnabled: true,
    defaultEmailEnabled: false
  },
  resource_collection_published: {
    label: "New collections on followed resources",
    description: "Notifies you when a public collection includes resources you follow.",
    category: "Community",
    defaultInAppEnabled: true,
    defaultEmailEnabled: false
  },
  collection_updated: {
    label: "Collection updates",
    description: "Tracks edits to public collections you follow.",
    category: "Community",
    defaultInAppEnabled: true,
    defaultEmailEnabled: false
  },
  discussion_replied: {
    label: "Discussion replies",
    description: "Alerts you when a thread you follow gets a new reply.",
    category: "Community",
    defaultInAppEnabled: true,
    defaultEmailEnabled: true
  }
};

export function isNotificationEventType(eventType: string): eventType is NotificationEventType {
  return notificationEventTypes.includes(eventType as NotificationEventType);
}

export function getNotificationEventConfig(eventType: string): NotificationEventConfig {
  if (isNotificationEventType(eventType)) {
    return notificationEventCatalog[eventType];
  }

  return {
    label: eventType.replaceAll("_", " "),
    description: "Custom system notification.",
    category: "Custom",
    defaultInAppEnabled: true,
    defaultEmailEnabled: false
  };
}
