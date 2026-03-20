"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type DiscussionPinToggleProps = {
  threadId: string;
  initialPinned: boolean;
};

export function DiscussionPinToggle({ threadId, initialPinned }: DiscussionPinToggleProps) {
  const router = useRouter();
  const [isPinned, setIsPinned] = useState(initialPinned);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function togglePinned() {
    setPending(true);
    setError(null);

    try {
      const response = await fetch(`/api/discussions/${threadId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ isPinned: !isPinned })
      });

      const payload = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(payload?.error || "Unable to update discussion pin state");
      }

      setIsPinned(Boolean(payload?.thread?.isPinned ?? !isPinned));
      router.refresh();
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "Unable to update discussion pin state");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="stack small-gap">
      <button type="button" className="button button-secondary button-small" onClick={togglePinned} disabled={pending}>
        {pending ? "Saving…" : isPinned ? "Unpin thread" : "Pin thread"}
      </button>
      {error ? <span className="muted">{error}</span> : null}
    </div>
  );
}
