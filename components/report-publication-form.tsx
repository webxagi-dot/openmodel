"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

type ReportPublicationFormProps = {
  submissionId: string;
  currentVisibility: "private" | "public";
};

export function ReportPublicationForm({ submissionId, currentVisibility }: ReportPublicationFormProps) {
  const router = useRouter();
  const [visibility, setVisibility] = useState<"private" | "public">(currentVisibility);
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);

    try {
      const response = await fetch(`/api/submissions/${submissionId}/report`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ visibility, note })
      });

      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(payload.error || "Unable to update report visibility");
      }

      setNote("");
      router.refresh();
    } catch (publicationError) {
      setError(publicationError instanceof Error ? publicationError.message : "Unable to update report visibility");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="detail-section stack" onSubmit={handleSubmit}>
      <h2>Report visibility</h2>
      <label className="field">
        <span>Visibility</span>
        <select value={visibility} onChange={(event) => setVisibility(event.target.value as "private" | "public")}>
          <option value="private">Private</option>
          <option value="public">Public</option>
        </select>
      </label>
      <label className="field">
        <span>Publication note</span>
        <textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Explain why this report should be public or private."
          rows={4}
        />
      </label>

      {error ? <div className="notice notice-error">{error}</div> : null}

      <div className="card-actions">
        <button type="submit" className="button button-primary" disabled={pending}>
          {pending ? "Saving..." : "Save visibility"}
        </button>
      </div>
    </form>
  );
}
