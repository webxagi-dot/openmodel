import Link from "next/link";

import { getAverageSkillScore } from "@/lib/data";
import { Skill } from "@/lib/types";

type SkillCardProps = {
  skill: Skill;
};

export function SkillCard({ skill }: SkillCardProps) {
  const opennessScore = getAverageSkillScore(skill);
  const organizationHref = skill.organizationSlug ? `/organizations/${skill.organizationSlug}` : null;

  return (
    <article className="catalog-card">
      <div className="card-topline">
        <span className="pill pill-strong">{skill.opennessTier}</span>
        <span className="muted">Updated {skill.updatedAt}</span>
      </div>

      <div className="card-heading">
        <div>
          <h3>{skill.name}</h3>
          <p>
            {organizationHref ? (
              <Link href={organizationHref} className="muted">
                {skill.organization}
              </Link>
            ) : (
              skill.organization
            )}
          </p>
        </div>
        <div className="score-chip">
          <strong>{opennessScore}</strong>
          <span>Open score</span>
        </div>
      </div>

      <p className="card-summary">{skill.summary}</p>

      <div className="chip-row">
        {skill.categories.map((item) => (
          <span key={item} className="pill">
            {item}
          </span>
        ))}
        {skill.runtimes.map((item) => (
          <span key={item} className="pill pill-subtle">
            {item}
          </span>
        ))}
      </div>

      <div className="stat-row">
        <div>
          <span>Runtime</span>
          <strong>{skill.runtimes[0] ?? "Open"}</strong>
        </div>
        <div>
          <span>Models</span>
          <strong>{skill.supportedModels.length}</strong>
        </div>
        <div>
          <span>License</span>
          <strong>{skill.license}</strong>
        </div>
      </div>

      <div className="card-actions">
        <Link href={`/skills/${skill.slug}`} className="button button-primary">
          View skill
        </Link>
        <Link href={`/skills/${skill.slug}#deploy`} className="button button-secondary">
          Deploy skill
        </Link>
        <span className="muted">{skill.installs} monthly installs</span>
      </div>
    </article>
  );
}
