"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

type DiscussionReplyFormProps = {
  threadId: string;
  canPost: boolean;
};

export function DiscussionReplyForm({ threadId, canPost }: DiscussionReplyFormProps) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);

    try {
      const response = await fetch(`/api/discussions/${threadId}/posts`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ body })
      });

      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(payload.error || "Unable to publish reply");
      }

      setBody("");
      router.refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to publish reply");
    } finally {
      setPending(false);
    }
  }

  if (!canPost) {
    return (
      <article className="detail-section stack">
        <h2>Reply</h2>
        <div className="notice notice-info">Sign in to add a reply and continue the discussion.</div>
        <div className="card-actions">
          <Link href="/login" className="button button-primary">
            Sign in to reply
          </Link>
        </div>
      </article>
    );
  }

  return (
    <form className="detail-section stack" onSubmit={handleSubmit}>
      <h2>Reply</h2>
      <label className="field">
        <span>Your reply</span>
        <textarea
          value={body}
          onChange={(event) => setBody(event.target.value)}
          placeholder="Add implementation details, experience reports, or governance recommendations."
          rows={4}
        />
      </label>

      {error ? <div className="notice notice-error">{error}</div> : null}

      <div className="card-actions">
        <button type="submit" className="button button-primary" disabled={pending}>
          {pending ? "Replying..." : "Post reply"}
        </button>
      </div>
    </form>
  );
}
