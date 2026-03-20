"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useMemo, useState } from "react";

type NotificationPreferenceItem = {
  eventType: string;
  label: string;
  description: string;
  category: string;
  inAppEnabled: boolean;
  emailEnabled: boolean;
  defaultInAppEnabled: boolean;
  defaultEmailEnabled: boolean;
};

type NotificationPreferencesFormProps = {
  preferences: NotificationPreferenceItem[];
};

export function NotificationPreferencesForm({ preferences }: NotificationPreferencesFormProps) {
  const router = useRouter();
  const [items, setItems] = useState(preferences);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const categoryCount = useMemo(() => new Set(items.map((item) => item.category)).size, [items]);

  function updateItem(eventType: string, key: "inAppEnabled" | "emailEnabled", value: boolean) {
    setItems((current) =>
      current.map((item) => (item.eventType === eventType ? { ...item, [key]: value } : item))
    );
  }

  function resetDefaults() {
    setItems((current) =>
      current.map((item) => ({
        ...item,
        inAppEnabled: item.defaultInAppEnabled,
        emailEnabled: item.defaultEmailEnabled
      }))
    );
    setMessage("Defaults restored locally. Save to apply them.");
    setError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage(null);
    setError(null);

    try {
      const response = await fetch("/api/notification-preferences", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          preferences: items.map((item) => ({
            eventType: item.eventType,
            inAppEnabled: item.inAppEnabled,
            emailEnabled: item.emailEnabled
          }))
        })
      });
      const payload = (await response.json()) as {
        error?: string;
        preferences?: NotificationPreferenceItem[];
      };

      if (!response.ok || !payload.preferences) {
        throw new Error(payload.error || "Unable to save notification preferences");
      }

      setItems(payload.preferences);
      setMessage("Notification preferences saved.");
      router.refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to save notification preferences");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="detail-section stack" onSubmit={handleSubmit}>
      <div className="section-header compact-section-header">
        <span className="eyebrow">Delivery settings</span>
        <h2>Control how review activity reaches you</h2>
        <p>{items.length} event types across {categoryCount} operating areas. Email delivery is staged locally for future provider integration.</p>
      </div>

      <div className="notice notice-info">
        In-app delivery powers the live inbox today. Email preferences are stored now so outbound channels can be enabled later without reworking policy.
      </div>

      <div className="table-shell">
        <table className="benchmark-table">
          <thead>
            <tr>
              <th>Event</th>
              <th>Category</th>
              <th>In-app</th>
              <th>Email</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.eventType}>
                <td>
                  <strong>{item.label}</strong>
                  <p className="table-subcopy">{item.description}</p>
                </td>
                <td>{item.category}</td>
                <td className="table-check">
                  <label className="checkbox-label" aria-label={`Toggle in-app delivery for ${item.label}`}>
                    <input
                      className="checkbox-input"
                      type="checkbox"
                      checked={item.inAppEnabled}
                      onChange={(event) => updateItem(item.eventType, "inAppEnabled", event.target.checked)}
                    />
                  </label>
                </td>
                <td className="table-check">
                  <label className="checkbox-label" aria-label={`Toggle email delivery for ${item.label}`}>
                    <input
                      className="checkbox-input"
                      type="checkbox"
                      checked={item.emailEnabled}
                      onChange={(event) => updateItem(item.eventType, "emailEnabled", event.target.checked)}
                    />
                  </label>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {error ? <div className="notice notice-error">{error}</div> : null}
      {message ? <div className="notice notice-success">{message}</div> : null}

      <div className="card-actions">
        <button type="submit" className="button button-primary" disabled={pending}>
          {pending ? "Saving..." : "Save preferences"}
        </button>
        <button type="button" className="button button-secondary" onClick={resetDefaults} disabled={pending}>
          Reset to defaults
        </button>
      </div>
    </form>
  );
}
