"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

type NotificationItem = {
  id: string;
  title: string;
  body: string;
  level: string;
  status: string;
  eventType: string;
  actionUrl?: string | null;
  createdAt: string | Date;
  organization?: {
    slug: string;
    name: string;
  } | null;
  submission?: {
    id: string;
    releaseName: string;
    slug: string;
  } | null;
};

type NotificationListProps = {
  notifications: NotificationItem[];
};

export function NotificationList({ notifications }: NotificationListProps) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [pendingAll, setPendingAll] = useState(false);

  async function updateNotification(id: string, status: "read" | "archived") {
    setPendingId(id);

    try {
      await fetch(`/api/notifications/${id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ status })
      });
      router.refresh();
    } finally {
      setPendingId(null);
    }
  }

  async function markAllRead() {
    setPendingAll(true);

    try {
      await fetch("/api/notifications", {
        method: "PATCH"
      });
      router.refresh();
    } finally {
      setPendingAll(false);
    }
  }

  return (
    <div className="section-block">
      <div className="feature-card banner-card">
        <div>
          <h3>Notification center</h3>
          <p>Track review assignments, artifact evidence, report publication, reminders, and job outcomes.</p>
        </div>
        <button type="button" className="button button-secondary" onClick={markAllRead} disabled={pendingAll}>
          {pendingAll ? "Marking..." : "Mark all read"}
        </button>
      </div>

      <div className="stack small-gap">
        {notifications.length > 0 ? (
          notifications.map((notification) => (
            <article key={notification.id} className="detail-section stack small-gap">
              <div className="card-actions">
                <div className="stack small-gap">
                  <div className="card-actions">
                    <strong>{notification.title}</strong>
                    <span className={`status status-${notification.level}`}>{notification.level}</span>
                    <span className={`status status-${notification.status}`}>{notification.status}</span>
                  </div>
                  <p>{notification.body}</p>
                  <span className="muted">{new Date(notification.createdAt).toLocaleString()}</span>
                </div>
                <div className="card-actions">
                  {notification.actionUrl ? (
                    <Link href={notification.actionUrl} className="button button-secondary button-small">
                      Open
                    </Link>
                  ) : null}
                  {notification.status === "unread" ? (
                    <button
                      type="button"
                      className="button button-secondary button-small"
                      onClick={() => updateNotification(notification.id, "read")}
                      disabled={pendingId === notification.id}
                    >
                      Read
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="button button-secondary button-small"
                    onClick={() => updateNotification(notification.id, "archived")}
                    disabled={pendingId === notification.id}
                  >
                    Archive
                  </button>
                </div>
              </div>
            </article>
          ))
        ) : (
          <article className="detail-section">
            <h2>No notifications yet</h2>
            <p>When assignments, reminders, uploads, reports, or jobs change, they will land here.</p>
          </article>
        )}
      </div>
    </div>
  );
}
