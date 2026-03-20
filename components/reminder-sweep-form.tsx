"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type ReminderSweepFormProps = {
  organizationSlug?: string;
  buttonLabel?: string;
  scopeLabel?: string;
};

export function ReminderSweepForm({
  organizationSlug,
  buttonLabel = "Run reminder sweep",
  scopeLabel = "this queue"
}: ReminderSweepFormProps) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function handleRun() {
    setPending(true);
    setError(null);
    setMessage(null);

    try {
      const response = await fetch("/api/reminders/sweep", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ organizationSlug })
      });
      const payload = (await response.json()) as {
        error?: string;
        summary?: {
          scanned: number;
          created: number;
          dueSoon: number;
          overdue: number;
          escalated: number;
        };
      };

      if (!response.ok || !payload.summary) {
        throw new Error(payload.error || "Unable to run reminder sweep");
      }

      const { summary } = payload;
      setMessage(
        summary.created > 0
          ? `${summary.created} reminders created · ${summary.dueSoon} due soon · ${summary.overdue} overdue · ${summary.escalated} escalated.`
          : `No new reminders needed for ${scopeLabel}.`
      );
      router.refresh();
    } catch (sweepError) {
      setError(sweepError instanceof Error ? sweepError.message : "Unable to run reminder sweep");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="stack small-gap">
      <div className="card-actions">
        <button type="button" className="button button-secondary" onClick={handleRun} disabled={pending}>
          {pending ? "Sweeping..." : buttonLabel}
        </button>
      </div>
      {error ? <div className="notice notice-error">{error}</div> : null}
      {message ? <div className="notice notice-success">{message}</div> : null}
    </div>
  );
}
