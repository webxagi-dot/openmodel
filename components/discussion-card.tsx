import Link from "next/link";

import { PublicDiscussionThreadListRecord, getCatalogResourceLabel } from "@/lib/community";
import { formatSubmissionDate } from "@/lib/submissions";

type DiscussionCardProps = {
  thread: PublicDiscussionThreadListRecord;
};

export function DiscussionCard({ thread }: DiscussionCardProps) {
  return (
    <article className="catalog-card">
      <div className="card-topline">
        <span className="pill pill-subtle">{thread.isPinned ? "Pinned discussion" : "Discussion"}</span>
        <span className="muted">Updated {formatSubmissionDate(thread.updatedAt)}</span>
      </div>

      <div className="card-heading">
        <div>
          <h3>{thread.title}</h3>
          <p>
            Started by {thread.createdBy.name} · {thread.createdBy.title}
          </p>
        </div>
        <div className="score-chip">
          <strong>{thread._count.posts}</strong>
          <span>Replies</span>
        </div>
      </div>

      <p className="card-summary">{thread.body}</p>

      <div className="card-actions">
        <Link href={`/discussions/${thread.id}`} className="button button-primary">
          Open thread
        </Link>
        {thread.resource ? (
          <Link href={thread.resource.href} className="button button-secondary">
            {getCatalogResourceLabel(thread.resourceType)}: {thread.resource.name}
          </Link>
        ) : (
          <span className="muted">Resource unavailable</span>
        )}
      </div>
    </article>
  );
}
