"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

type ReviewerUser = {
  id: string;
  name: string;
  email: string;
  title: string;
};

interface ReviewerAssignmentFormProps {
  submissionId: string;
  reviewers: ReviewerUser[];
}

export function ReviewerAssignmentForm({ submissionId, reviewers }: ReviewerAssignmentFormProps) {
  const router = useRouter();
  const [reviewerId, setReviewerId] = useState(reviewers[0]?.id ?? "");
  const [slaHours, setSlaHours] = useState(72);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reviewerId) return;

    setPending(true);
    setError(null);

    try {
      const response = await fetch(`/api/submissions/${submissionId}/assignments`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ reviewerId, slaHours })
      });

      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(payload.error || "Unable to assign reviewer");
      }

      router.refresh();
    } catch (assignmentError) {
      setError(assignmentError instanceof Error ? assignmentError.message : "Unable to assign reviewer");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="detail-section stack" onSubmit={handleSubmit}>
      <h2>Assign reviewer</h2>
      <label className="field">
        <span>Reviewer</span>
        <select value={reviewerId} onChange={(event) => setReviewerId(event.target.value)}>
          {reviewers.map((reviewer) => (
            <option key={reviewer.id} value={reviewer.id}>
              {reviewer.name} · {reviewer.title}
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        <span>SLA target</span>
        <select value={slaHours} onChange={(event) => setSlaHours(Number(event.target.value))}>
          <option value={24}>24 hours</option>
          <option value={48}>48 hours</option>
          <option value={72}>72 hours</option>
          <option value={168}>7 days</option>
        </select>
      </label>

      {error ? <div className="notice notice-error">{error}</div> : null}

      <div className="card-actions">
        <button type="submit" className="button button-primary" disabled={pending || !reviewerId}>
          {pending ? "Assigning..." : "Assign reviewer"}
        </button>
      </div>
    </form>
  );
}
