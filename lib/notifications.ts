import { Prisma } from "@/generated/prisma/sqlite";

import {
  getNotificationEventConfig,
  isNotificationEventType,
  notificationEventTypes,
  type NotificationEventType
} from "@/lib/notification-events";
import { prisma } from "@/lib/prisma";
import type { NotificationPreferenceInput } from "@/lib/validation";

const notificationInclude = {
  organization: {
    select: {
      id: true,
      slug: true,
      name: true
    }
  },
  submission: {
    select: {
      id: true,
      releaseName: true,
      slug: true
    }
  }
} satisfies Prisma.NotificationInclude;

export type NotificationRecord = Prisma.NotificationGetPayload<{
  include: typeof notificationInclude;
}>;

export type NotificationPreferenceView = {
  eventType: NotificationEventType;
  label: string;
  description: string;
  category: string;
  inAppEnabled: boolean;
  emailEnabled: boolean;
  defaultInAppEnabled: boolean;
  defaultEmailEnabled: boolean;
};

function buildPreferenceView(
  eventType: NotificationEventType,
  preference?: {
    inAppEnabled: boolean;
    emailEnabled: boolean;
  }
): NotificationPreferenceView {
  const config = getNotificationEventConfig(eventType);

  return {
    eventType,
    label: config.label,
    description: config.description,
    category: config.category,
    inAppEnabled: preference?.inAppEnabled ?? config.defaultInAppEnabled,
    emailEnabled: preference?.emailEnabled ?? config.defaultEmailEnabled,
    defaultInAppEnabled: config.defaultInAppEnabled,
    defaultEmailEnabled: config.defaultEmailEnabled
  };
}

export async function listNotificationsForUser(
  userId: string,
  status?: "unread" | "read" | "archived"
) {
  return prisma.notification.findMany({
    where: {
      userId,
      status: status ?? undefined
    },
    include: notificationInclude,
    orderBy: {
      createdAt: "desc"
    }
  });
}

export async function listNotificationPreferencesForUser(userId: string) {
  const preferences = await prisma.notificationPreference.findMany({
    where: { userId }
  });

  const preferenceMap = new Map(preferences.map((preference) => [preference.eventType, preference]));
  return notificationEventTypes.map((eventType) => buildPreferenceView(eventType, preferenceMap.get(eventType)));
}

export async function updateNotificationPreferences(
  userId: string,
  preferences: NotificationPreferenceInput[]
) {
  const uniquePreferences = new Map<NotificationEventType, NotificationPreferenceInput>();

  for (const preference of preferences) {
    uniquePreferences.set(preference.eventType, preference);
  }

  await prisma.$transaction(
    Array.from(uniquePreferences.values()).map((preference) =>
      prisma.notificationPreference.upsert({
        where: {
          userId_eventType: {
            userId,
            eventType: preference.eventType
          }
        },
        update: {
          inAppEnabled: preference.inAppEnabled,
          emailEnabled: preference.emailEnabled
        },
        create: {
          userId,
          eventType: preference.eventType,
          inAppEnabled: preference.inAppEnabled,
          emailEnabled: preference.emailEnabled
        }
      })
    )
  );

  return listNotificationPreferencesForUser(userId);
}

export async function getUnreadNotificationCount(userId: string) {
  return prisma.notification.count({
    where: {
      userId,
      status: "unread"
    }
  });
}

export async function markNotificationStatus(
  notificationId: string,
  userId: string,
  status: "read" | "archived"
) {
  return prisma.notification.updateMany({
    where: {
      id: notificationId,
      userId
    },
    data: {
      status,
      readAt: status === "read" ? new Date() : undefined
    }
  });
}

export async function markAllNotificationsRead(userId: string) {
  return prisma.notification.updateMany({
    where: {
      userId,
      status: "unread"
    },
    data: {
      status: "read",
      readAt: new Date()
    }
  });
}

async function resolveInAppRecipients(userIds: string[], eventType: string) {
  const uniqueUserIds = Array.from(new Set(userIds.filter(Boolean)));

  if (uniqueUserIds.length === 0 || !isNotificationEventType(eventType)) {
    return uniqueUserIds;
  }

  const defaults = getNotificationEventConfig(eventType);
  const preferences = await prisma.notificationPreference.findMany({
    where: {
      userId: {
        in: uniqueUserIds
      },
      eventType
    }
  });

  const allowedUserIds = new Set<string>();
  if (defaults.defaultInAppEnabled) {
    uniqueUserIds.forEach((userId) => allowedUserIds.add(userId));
  }

  for (const preference of preferences) {
    if (preference.inAppEnabled) {
      allowedUserIds.add(preference.userId);
    } else {
      allowedUserIds.delete(preference.userId);
    }
  }

  return uniqueUserIds.filter((userId) => allowedUserIds.has(userId));
}

export async function createUserNotifications(input: {
  userIds: string[];
  title: string;
  body: string;
  eventType: string;
  level?: "info" | "success" | "warning" | "critical";
  actionUrl?: string;
  organizationId?: string;
  submissionId?: string;
}) {
  const recipients = await resolveInAppRecipients(input.userIds, input.eventType);

  if (recipients.length === 0) {
    return { count: 0 };
  }

  return prisma.notification.createMany({
    data: recipients.map((userId) => ({
      userId,
      title: input.title,
      body: input.body,
      eventType: input.eventType,
      level: input.level ?? "info",
      actionUrl: input.actionUrl,
      organizationId: input.organizationId,
      submissionId: input.submissionId
    }))
  });
}

export function getNotificationLevelLabel(level: string) {
  switch (level) {
    case "success":
      return "Success";
    case "warning":
      return "Warning";
    case "critical":
      return "Critical";
    default:
      return "Info";
  }
}

export function getNotificationStatusLabel(status: string) {
  switch (status) {
    case "unread":
      return "Unread";
    case "read":
      return "Read";
    case "archived":
      return "Archived";
    default:
      return status;
  }
}
