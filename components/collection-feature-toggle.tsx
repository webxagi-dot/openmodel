"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type CollectionFeatureToggleProps = {
  slug: string;
  initialFeatured: boolean;
};

export function CollectionFeatureToggle({ slug, initialFeatured }: CollectionFeatureToggleProps) {
  const router = useRouter();
  const [isFeatured, setIsFeatured] = useState(initialFeatured);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggleFeatured() {
    setPending(true);
    setError(null);

    try {
      const response = await fetch(`/api/collections/${slug}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ isFeatured: !isFeatured })
      });

      const payload = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(payload?.error || "Unable to update collection feature state");
      }

      setIsFeatured(Boolean(payload?.collection?.isFeatured ?? !isFeatured));
      router.refresh();
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "Unable to update collection feature state");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="stack small-gap">
      <button type="button" className="button button-secondary button-small" onClick={toggleFeatured} disabled={pending}>
        {pending ? "Saving…" : isFeatured ? "Unfeature collection" : "Feature collection"}
      </button>
      {error ? <span className="muted">{error}</span> : null}
    </div>
  );
}
