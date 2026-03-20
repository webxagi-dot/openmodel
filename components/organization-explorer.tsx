"use client";

import { useMemo, useState } from "react";

import { OrganizationCard } from "@/components/organization-card";
import { OrganizationDirectoryEntry } from "@/lib/types";

type OrganizationExplorerProps = {
  organizations: OrganizationDirectoryEntry[];
};

export function OrganizationExplorer({ organizations }: OrganizationExplorerProps) {
  const [query, setQuery] = useState("");
  const [focus, setFocus] = useState("All");

  const focusOptions = useMemo(
    () => ["All", ...new Set(organizations.map((organization) => organization.focus))],
    [organizations]
  );

  const filtered = useMemo(() => {
    const normalized = query.toLowerCase();

    return organizations.filter((organization) => {
      const matchesQuery =
        normalized.length === 0 ||
        [
          organization.name,
          organization.focus,
          organization.summary,
          organization.mission,
          organization.community,
          ...organization.regions
        ]
          .join(" ")
          .toLowerCase()
          .includes(normalized);

      const matchesFocus = focus === "All" || organization.focus === focus;

      return matchesQuery && matchesFocus;
    });
  }, [focus, organizations, query]);

  return (
    <div className="explorer-shell">
      <div className="toolbar toolbar-wide">
        <label className="field">
          <span>Search</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search organizations, mission, community"
          />
        </label>

        <label className="field">
          <span>Focus</span>
          <select value={focus} onChange={(event) => setFocus(event.target.value)}>
            {focusOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="results-summary">
        <strong>{filtered.length}</strong>
        <span>developer-first organizations matched</span>
      </div>

      <div className="catalog-grid">
        {filtered.map((organization) => (
          <OrganizationCard key={organization.slug} organization={organization} />
        ))}
      </div>
    </div>
  );
}
