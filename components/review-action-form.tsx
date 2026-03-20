"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

type ReviewActionFormProps = {
  submissionId: string;
  currentStatus: string;
};

export function ReviewActionForm({ submissionId, currentStatus }: ReviewActionFormProps) {
  const router = useRouter();
  const [status, setStatus] = useState(currentStatus);
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);

    try {
      const response = await fetch(`/api/submissions/${submissionId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ status, note })
      });

      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(payload.error || "Failed to update submission");
      }

      setNote("");
      router.refresh();
    } catch (reviewError) {
      setError(reviewError instanceof Error ? reviewError.message : "Failed to update submission");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="detail-section stack" onSubmit={handleSubmit}>
      <h2>Reviewer action</h2>
      <div className="form-grid">
        <label className="field">
          <span>Status</span>
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="submitted">submitted</option>
            <option value="in_review">in review</option>
            <option value="changes_requested">changes requested</option>
            <option value="approved">approved</option>
            <option value="rejected">rejected</option>
          </select>
        </label>
        <label className="field">
          <span>Review note</span>
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Summarize what changed and why."
            rows={4}
          />
        </label>
      </div>

      {error ? <div className="notice notice-error">{error}</div> : null}

      <div className="card-actions">
        <button type="submit" className="button button-primary" disabled={pending}>
          {pending ? "Updating..." : "Update status"}
        </button>
      </div>
    </form>
  );
}
