import Link from "next/link";
import { notFound } from "next/navigation";

import { DiscussionPinToggle } from "@/components/discussion-pin-toggle";
import { DiscussionReplyForm } from "@/components/discussion-reply-form";
import { FollowToggleButton } from "@/components/follow-toggle-button";
import { getCurrentUser } from "@/lib/auth";
import { getCatalogResourceLabel, getPublicDiscussionThreadById } from "@/lib/community";
import { formatSubmissionDate } from "@/lib/submissions";

export const dynamic = "force-dynamic";

export default async function DiscussionThreadPage({ params }: { params: { id: string } }) {
  const [thread, user] = await Promise.all([
    getPublicDiscussionThreadById(params.id),
    getCurrentUser()
  ]);

  if (!thread) {
    notFound();
  }

  const resource = thread.resource;
  const canManageThread = user?.role === "reviewer";

  return (
    <div className="page-shell container detail-page">
      <section className="detail-hero">
        <div>
          <span className="eyebrow">{thread.isPinned ? "Pinned discussion" : "Discussion"}</span>
          <h1>{thread.title}</h1>
          <p>{thread.body}</p>
          <div className="chip-row">
            {resource ? (
              <>
                <Link href={resource.href} className="button button-secondary">
                  {getCatalogResourceLabel(thread.resourceType)}: {resource.name}
                </Link>
                <Link href={`/discussions?type=${thread.resourceType}&slug=${thread.resourceSlug}`} className="button button-secondary">
                  View related threads
                </Link>
              </>
            ) : null}
            <FollowToggleButton
              targetType="discussion"
              targetKey={thread.id}
              inactiveLabel="Watch thread"
              activeLabel="Watching"
              metricSingularLabel="watcher"
              metricPluralLabel="watchers"
              small
            />
            {canManageThread ? <DiscussionPinToggle threadId={thread.id} initialPinned={thread.isPinned} /> : null}
          </div>
        </div>

        <aside className="detail-sidebar">
          <div className="score-panel">
            <span>Started by</span>
            <strong>{thread.createdBy.name}</strong>
            <small>{thread.createdBy.title}</small>
          </div>
          <div className="stat-row compact">
            <div>
              <span>Replies</span>
              <strong>{thread._count.posts}</strong>
            </div>
            <div>
              <span>Updated</span>
              <strong>{formatSubmissionDate(thread.updatedAt)}</strong>
            </div>
            <div>
              <span>Pinned</span>
              <strong>{thread.isPinned ? "Yes" : "No"}</strong>
            </div>
          </div>
        </aside>
      </section>

      <section className="detail-layout">
        <div className="detail-main stack">
          <article className="detail-section">
            <h2>Replies</h2>
            <div className="stack small-gap">
              {thread.posts.length > 0 ? (
                thread.posts.map((post) => (
                  <div key={post.id} className="timeline-card">
                    <strong>{post.author.name}</strong>
                    <span className="muted">
                      {post.author.title} · {formatSubmissionDate(post.createdAt)}
                    </span>
                    <p>{post.body}</p>
                  </div>
                ))
              ) : (
                <div className="list-card">
                  <strong>No replies yet</strong>
                  <span>Be the first person to add implementation context or governance feedback.</span>
                </div>
              )}
            </div>
          </article>
        </div>

        <aside className="detail-aside stack">
          <DiscussionReplyForm threadId={thread.id} canPost={Boolean(user)} />
        </aside>
      </section>
    </div>
  );
}
