"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { FollowToggleButton } from "@/components/follow-toggle-button";

type ResourceCommunityPanelProps = {
  resourceType: "model" | "dataset" | "skill" | "organization";
  resourceSlug: string;
  resourceName: string;
};

type CollectionSummary = {
  slug: string;
  title: string;
};

type DiscussionSummary = {
  id: string;
  title: string;
};

export function ResourceCommunityPanel({ resourceType, resourceSlug, resourceName }: ResourceCommunityPanelProps) {
  const [collections, setCollections] = useState<CollectionSummary[]>([]);
  const [discussionCount, setDiscussionCount] = useState(0);
  const [collectionCount, setCollectionCount] = useState(0);
  const [threads, setThreads] = useState<DiscussionSummary[]>([]);

  const queryString = useMemo(() => {
    const params = new URLSearchParams({
      type: resourceType,
      slug: resourceSlug
    });

    return params.toString();
  }, [resourceSlug, resourceType]);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const [collectionsResponse, discussionsResponse] = await Promise.all([
          fetch(`/api/collections?${queryString}&limit=2`),
          fetch(`/api/discussions?${queryString}&limit=2`)
        ]);
        const collectionsPayload = (await collectionsResponse.json()) as {
          count?: number;
          collections?: CollectionSummary[];
        };
        const discussionsPayload = (await discussionsResponse.json()) as {
          count?: number;
          threads?: DiscussionSummary[];
        };

        if (!active) {
          return;
        }

        setCollectionCount(collectionsPayload.count || 0);
        setCollections(collectionsPayload.collections || []);
        setDiscussionCount(discussionsPayload.count || 0);
        setThreads(discussionsPayload.threads || []);
      } catch {
        if (!active) {
          return;
        }

        setCollectionCount(0);
        setDiscussionCount(0);
        setCollections([]);
        setThreads([]);
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, [queryString]);

  return (
    <article className="detail-section">
      <h2>Community</h2>
      <div className="stack small-gap">
        <FollowToggleButton
          targetType={resourceType}
          targetKey={resourceSlug}
          inactiveLabel={`Follow ${resourceType}`}
          activeLabel="Following"
          metricSingularLabel="follower"
          metricPluralLabel="followers"
        />
        <Link href={`/collections?${queryString}`} className="list-card linked-card">
          <strong>{collectionCount} collections</strong>
          <span>See curated stacks that include {resourceName}.</span>
        </Link>
        <Link href={`/discussions?${queryString}`} className="list-card linked-card">
          <strong>{discussionCount} discussions</strong>
          <span>Open threads around implementation, evaluation, and governance.</span>
        </Link>
        {collections.map((collection) => (
          <Link key={collection.slug} href={`/collections/${collection.slug}`} className="list-card linked-card">
            <strong>{collection.title}</strong>
            <span>Collection including this {resourceType}</span>
          </Link>
        ))}
        {threads.map((thread) => (
          <Link key={thread.id} href={`/discussions/${thread.id}`} className="list-card linked-card">
            <strong>{thread.title}</strong>
            <span>Join the community thread</span>
          </Link>
        ))}
      </div>
    </article>
  );
}
