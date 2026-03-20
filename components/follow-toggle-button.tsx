"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

type FollowTargetType = "model" | "dataset" | "skill" | "organization" | "collection" | "discussion";

type FollowToggleButtonProps = {
  targetType: FollowTargetType;
  targetKey: string;
  inactiveLabel: string;
  activeLabel: string;
  metricSingularLabel: string;
  metricPluralLabel: string;
  small?: boolean;
};

type FollowSnapshot = {
  count?: number;
  isFollowing?: boolean;
  canFollow?: boolean;
  error?: string;
};

function formatMetric(count: number, singular: string, plural: string) {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function FollowToggleButton({
  targetType,
  targetKey,
  inactiveLabel,
  activeLabel,
  metricSingularLabel,
  metricPluralLabel,
  small = false
}: FollowToggleButtonProps) {
  const router = useRouter();
  const [count, setCount] = useState(0);
  const [isFollowing, setIsFollowing] = useState(false);
  const [canFollow, setCanFollow] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const queryString = useMemo(() => {
    const params = new URLSearchParams({
      type: targetType,
      key: targetKey
    });

    return params.toString();
  }, [targetKey, targetType]);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const response = await fetch(`/api/follows?${queryString}`, {
          cache: "no-store"
        });
        const payload = (await response.json()) as FollowSnapshot;

        if (!response.ok) {
          throw new Error(payload.error || "Unable to load follow state");
        }

        if (!active) {
          return;
        }

        setCount(payload.count || 0);
        setIsFollowing(Boolean(payload.isFollowing));
        setCanFollow(Boolean(payload.canFollow));
        setError(null);
      } catch (requestError) {
        if (!active) {
          return;
        }

        setError(requestError instanceof Error ? requestError.message : "Unable to load follow state");
      } finally {
        if (active) {
          setLoaded(true);
        }
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, [queryString]);

  async function toggleFollow() {
    setPending(true);
    setError(null);

    try {
      const response = await fetch("/api/follows", {
        method: isFollowing ? "DELETE" : "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          targetType,
          targetKey
        })
      });
      const payload = (await response.json()) as FollowSnapshot;

      if (!response.ok) {
        throw new Error(payload.error || "Unable to update follow state");
      }

      setCount(payload.count || 0);
      setIsFollowing(Boolean(payload.isFollowing));
      setCanFollow(Boolean(payload.canFollow));
      router.refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to update follow state");
    } finally {
      setPending(false);
    }
  }

  const buttonClassName = small ? "button button-secondary button-small" : "button button-secondary";

  if (!loaded) {
    return (
      <div className="stack small-gap">
        <button type="button" className={buttonClassName} disabled>
          Loading…
        </button>
      </div>
    );
  }

  return (
    <div className="stack small-gap">
      {canFollow ? (
        <button type="button" className={buttonClassName} onClick={toggleFollow} disabled={pending}>
          {pending ? "Saving…" : isFollowing ? activeLabel : inactiveLabel}
        </button>
      ) : (
        <Link href="/login" className={buttonClassName}>
          {inactiveLabel}
        </Link>
      )}
      <span className="muted">{formatMetric(count, metricSingularLabel, metricPluralLabel)}</span>
      {error ? <span className="muted">{error}</span> : null}
    </div>
  );
}
