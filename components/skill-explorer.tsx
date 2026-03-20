"use client";

import { useMemo, useState } from "react";

import { SkillCard } from "@/components/skill-card";
import { Skill } from "@/lib/types";

type SkillExplorerProps = {
  skills: Skill[];
};

const categoryOptions = ["All", "Review Ops", "Governance", "Evaluation", "Benchmarks", "Data Ops"];
const runtimeOptions = ["All", "Codex CLI", "TypeScript", "Python"];

export function SkillExplorer({ skills }: SkillExplorerProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [runtime, setRuntime] = useState("All");

  const filtered = useMemo(() => {
    const normalized = query.toLowerCase();

    return skills.filter((skill) => {
      const matchesQuery =
        normalized.length === 0 ||
        [skill.name, skill.organization, skill.summary, ...skill.categories, ...skill.runtimes]
          .join(" ")
          .toLowerCase()
          .includes(normalized);

      const matchesCategory = category === "All" || skill.categories.includes(category);
      const matchesRuntime = runtime === "All" || skill.runtimes.includes(runtime);

      return matchesQuery && matchesCategory && matchesRuntime;
    });
  }, [skills, query, category, runtime]);

  return (
    <div className="explorer-shell">
      <div className="toolbar">
        <label className="field">
          <span>Search</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search skills, orgs, categories"
          />
        </label>

        <label className="field">
          <span>Category</span>
          <select value={category} onChange={(event) => setCategory(event.target.value)}>
            {categoryOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Runtime</span>
          <select value={runtime} onChange={(event) => setRuntime(event.target.value)}>
            {runtimeOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="results-summary">
        <strong>{filtered.length}</strong>
        <span>fully open skills matched</span>
      </div>

      <div className="catalog-grid">
        {filtered.map((skill) => (
          <SkillCard key={skill.slug} skill={skill} />
        ))}
      </div>
    </div>
  );
}
