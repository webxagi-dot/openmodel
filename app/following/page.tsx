import Link from "next/link";

import { FollowToggleButton } from "@/components/follow-toggle-button";
import { SectionHeader } from "@/components/section-header";
import { requireUser } from "@/lib/auth";
import { listFollowedTargets } from "@/lib/follows";
import { formatSubmissionDate } from "@/lib/submissions";

export const dynamic = "force-dynamic";

function getActionCopy(targetType: string) {
  if (targetType === "discussion") {
    return {
      inactiveLabel: "Watch thread",
      activeLabel: "Watching",
      metricSingularLabel: "watcher",
      metricPluralLabel: "watchers"
    };
  }

  return {
    inactiveLabel: "Follow",
    activeLabel: "Following",
    metricSingularLabel: "follower",
    metricPluralLabel: "followers"
  };
}

export default async function FollowingPage() {
  const user = await requireUser();
  const follows = await listFollowedTargets(user.id);

  return (
    <div className="page-shell container section-block">
      <SectionHeader
        eyebrow="Following"
        title="Track the releases, collections, and threads that matter to your team"
        description="Use your follow list as a working watch surface for open resources, active community curation, and technical debates worth revisiting."
      />

      {follows.length > 0 ? (
        <div className="catalog-grid">
          {follows.map((follow) => {
            const actionCopy = getActionCopy(follow.targetType);

            return (
              <article key={follow.id} className="catalog-card">
                <div className="card-topline">
                  <span className="pill pill-subtle">{follow.eyebrow}</span>
                  <span className="muted">Following since {formatSubmissionDate(follow.followedAt)}</span>
                </div>

                <div className="card-heading">
                  <div>
                    <h3>{follow.title}</h3>
                    <p>{follow.meta}</p>
                  </div>
                </div>

                <p className="card-summary">{follow.summary}</p>

                <div className="card-actions">
                  <Link href={follow.href} className="button button-primary">
                    Open
                  </Link>
                  <FollowToggleButton
                    targetType={follow.targetType}
                    targetKey={follow.targetKey}
                    inactiveLabel={actionCopy.inactiveLabel}
                    activeLabel={actionCopy.activeLabel}
                    metricSingularLabel={actionCopy.metricSingularLabel}
                    metricPluralLabel={actionCopy.metricPluralLabel}
                    small
                  />
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="empty-state">
          <h2>Nothing followed yet</h2>
          <p>
            Follow models, datasets, skills, organizations, collections, or discussion threads to build a working watchlist.
          </p>
          <div className="chip-row">
            <Link href="/models" className="button button-primary">
              Explore models
            </Link>
            <Link href="/skills" className="button button-secondary">
              Explore skills
            </Link>
            <Link href="/collections" className="button button-secondary">
              Browse collections
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
