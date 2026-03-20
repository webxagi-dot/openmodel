import { NotificationList } from "@/components/notification-list";
import { NotificationPreferencesForm } from "@/components/notification-preferences-form";
import { requireUser } from "@/lib/auth";
import {
  listNotificationPreferencesForUser,
  listNotificationsForUser
} from "@/lib/notifications";

export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const user = await requireUser();
  const [notifications, preferences] = await Promise.all([
    listNotificationsForUser(user.id),
    listNotificationPreferencesForUser(user.id)
  ]);

  return (
    <div className="page-shell container section-block">
      <div className="section-header">
        <span className="eyebrow">Notifications</span>
        <h2>Stay on top of review operations</h2>
        <p>All reminders, evidence uploads, report changes, assignments, and job updates land here with per-event delivery controls.</p>
      </div>
      <NotificationPreferencesForm preferences={preferences} />
      <NotificationList notifications={notifications} />
    </div>
  );
}
