import {
  benchmarkRows,
  datasets,
  getAverageAuditScore,
  getAverageSkillScore,
  getSkillBySlug,
  models,
  organizations,
  skills
} from "@/lib/data";
import {
  OrganizationDirectoryEntry,
  OrganizationProfile,
  Skill,
  SkillManifest,
  SkillPackage
} from "@/lib/types";

const organizationProfiles: Record<string, OrganizationProfile> = {
  "open-frontier-labs": {
    website: "https://example.com/open-frontier-labs",
    mission: "Build sovereign-ready open models and review systems that public institutions and product teams can inspect end to end.",
    community: "Ships public review fixtures, contributor-ready audit schemas, and reusable release workflows for operators.",
    founded: "2023",
    maintainers: 18,
    regions: ["Global", "China-ready", "EU-ready"]
  },
  "commons-compute": {
    website: "https://example.com/commons-compute",
    mission: "Turn open model evaluation and software intelligence into shared infrastructure instead of closed services.",
    community: "Maintains benchmark packs, agent eval harnesses, and open code corpora with contributor playbooks.",
    founded: "2022",
    maintainers: 24,
    regions: ["North America", "Europe", "Remote-first"]
  },
  "open-vision-guild": {
    website: "https://example.com/open-vision-guild",
    mission: "Keep multimodal models accountable by publishing attributable datasets, lineage tooling, and auditable vision releases.",
    community: "Coordinates dataset corrections, takedown replays, and multimodal governance reviews with external maintainers.",
    founded: "2024",
    maintainers: 15,
    regions: ["Global", "Latin America", "SEA"]
  }
};

const skillPackages: Record<string, SkillPackage> = {
  "release-readiness-auditor": {
    packageName: "@open-frontier/release-readiness-auditor",
    latestVersion: "1.4.0",
    repositoryUrl: "https://example.com/open-frontier-labs/release-readiness-auditor",
    manifestPath: "skills/release-readiness-auditor/skill.yaml",
    entrypoint: "dist/index.js#auditRelease",
    maintainers: ["Maya Lin", "Jon Park", "Release Ops SIG"],
    inputs: [
      {
        name: "release_bundle",
        type: "OpenReleaseBundle",
        required: true,
        description: "Manifest with code, weights, data, licenses, and reproducibility evidence for one release candidate."
      },
      {
        name: "policy_profile",
        type: "ReadinessPolicy",
        required: false,
        description: "Organization policy pack with mandatory evidence checks, waiver rules, and escalation targets."
      }
    ],
    outputs: [
      {
        name: "audit_summary",
        type: "ReadinessReport",
        required: true,
        description: "Structured pass, warn, fail output with blocker list, evidence links, and operator-ready recommendations."
      },
      {
        name: "review_artifacts",
        type: "ArtifactBundle",
        required: true,
        description: "Portable JSON and Markdown bundle for reviewer dashboards, API exports, and publish workflows."
      }
    ],
    releases: [
      {
        version: "1.4.0",
        publishedAt: "2026-03-08",
        changelog: "Adds stricter license separation checks and reproducibility trace validation for pre-publish review.",
        compatibility: ["Atlas 7B Instruct", "Polaris Code 15B"]
      },
      {
        version: "1.3.2",
        publishedAt: "2026-02-19",
        changelog: "Introduces waiver annotations and machine-readable blocker categories.",
        compatibility: ["Atlas 7B Instruct"]
      },
      {
        version: "1.2.0",
        publishedAt: "2026-01-25",
        changelog: "Stabilizes manifest schema and ships replayable failing fixtures for CI.",
        compatibility: ["Atlas 7B Instruct", "Polaris Code 15B"]
      }
    ]
  },
  "multilingual-eval-orchestrator": {
    packageName: "@commons-compute/multilingual-eval-orchestrator",
    latestVersion: "0.9.5",
    repositoryUrl: "https://example.com/commons-compute/multilingual-eval-orchestrator",
    manifestPath: "skills/multilingual-eval-orchestrator/skill.yaml",
    entrypoint: "eval_orchestrator.main:run",
    maintainers: ["Sasha Reed", "Benchmarks WG", "Commons Compute"],
    inputs: [
      {
        name: "model_target",
        type: "ModelReference",
        required: true,
        description: "Catalog slug or inference endpoint descriptor for the model under evaluation."
      },
      {
        name: "suite_manifest",
        type: "BenchmarkSuite",
        required: true,
        description: "Versioned prompt pack, metric adapters, sampling policy, and reporting schema."
      }
    ],
    outputs: [
      {
        name: "summary",
        type: "BenchmarkSummary",
        required: true,
        description: "Normalized benchmark report with score tables, variance notes, and environment metadata."
      },
      {
        name: "trace_bundle",
        type: "TraceBundle",
        required: true,
        description: "Prompt, output, metric, and seed traces that support public verification and leaderboard review."
      }
    ],
    releases: [
      {
        version: "0.9.5",
        publishedAt: "2026-03-06",
        changelog: "Adds multilingual chat suite v1 and multimodal-ready report schemas.",
        compatibility: ["Atlas 7B Instruct", "Polaris Code 15B", "Orion VLM 9B"]
      },
      {
        version: "0.9.0",
        publishedAt: "2026-02-13",
        changelog: "Introduces portable trace exports and diffable comparison reports.",
        compatibility: ["Atlas 7B Instruct", "Polaris Code 15B"]
      },
      {
        version: "0.8.4",
        publishedAt: "2026-01-18",
        changelog: "Hardens environment hashing and run replay metadata.",
        compatibility: ["Atlas 7B Instruct"]
      }
    ]
  },
  "dataset-lineage-keeper": {
    packageName: "@open-vision/lineage-keeper",
    latestVersion: "2.1.1",
    repositoryUrl: "https://example.com/open-vision-guild/dataset-lineage-keeper",
    manifestPath: "skills/dataset-lineage-keeper/skill.yaml",
    entrypoint: "dist/lineage.js#runLineageWorkflow",
    maintainers: ["Open Vision Guild", "Data Governance Circle"],
    inputs: [
      {
        name: "dataset_manifest",
        type: "DatasetManifest",
        required: true,
        description: "Source and derived-pack manifest containing attribution, takedown, and dependency edges."
      },
      {
        name: "change_event",
        type: "LineageChangeEvent",
        required: false,
        description: "Asset removal, relicensing, or correction event that should propagate through downstream packs."
      }
    ],
    outputs: [
      {
        name: "lineage_graph",
        type: "LineageGraph",
        required: true,
        description: "Portable graph showing upstream sources, derived packs, and dependency impact for each asset."
      },
      {
        name: "propagation_log",
        type: "PropagationLog",
        required: true,
        description: "Replayable audit log describing how removals and corrections changed downstream dataset slices."
      }
    ],
    releases: [
      {
        version: "2.1.1",
        publishedAt: "2026-03-04",
        changelog: "Adds replay summaries for reviewer dashboards and downstream pack checksum validation.",
        compatibility: ["Orion VLM 9B"]
      },
      {
        version: "2.0.0",
        publishedAt: "2026-02-08",
        changelog: "Migrates lineage schema to stable v2 with derived-pack edges and artifact tombstones.",
        compatibility: ["Orion VLM 9B"]
      },
      {
        version: "1.9.3",
        publishedAt: "2026-01-12",
        changelog: "Improves takedown replay fixtures and reviewer annotations.",
        compatibility: ["Orion VLM 9B"]
      }
    ]
  }
};

type CatalogFilters = {
  q?: string | null;
  type?: string | null;
  organization?: string | null;
  task?: string | null;
  category?: string | null;
  runtime?: string | null;
  model?: string | null;
  focus?: string | null;
  limit?: number;
};

function normalize(value?: string | null) {
  return value?.trim().toLowerCase() ?? "";
}

function matchesQuery(parts: string[], query?: string | null) {
  const normalized = normalize(query);

  if (!normalized) {
    return true;
  }

  return parts.join(" ").toLowerCase().includes(normalized);
}

function resolveOrganizationName(value?: string | null) {
  const normalized = normalize(value);

  if (!normalized) {
    return undefined;
  }

  const directMatch = organizations.find(
    (organization) =>
      organization.slug.toLowerCase() === normalized || organization.name.toLowerCase() === normalized
  );

  return directMatch?.name ?? value;
}

export function getOrganizationBySlug(slug: string) {
  return organizations.find((organization) => organization.slug === slug);
}

export function getOrganizationByName(name: string) {
  return organizations.find((organization) => organization.name === name);
}

export function getOrganizationProfile(slug: string) {
  return organizationProfiles[slug];
}

export function getOrganizationCatalog(slug: string) {
  const organization = getOrganizationBySlug(slug);

  if (!organization) {
    return null;
  }

  const profile = getOrganizationProfile(slug);
  const organizationModels = models.filter((model) => model.organization === organization.name);
  const organizationDatasets = datasets.filter((dataset) => dataset.organization === organization.name);
  const organizationSkills = skills.filter((skill) => skill.organization === organization.name);
  const scores = [
    ...organizationModels.map((model) => getAverageAuditScore(model)),
    ...organizationDatasets.map((dataset) => dataset.documentationScore),
    ...organizationSkills.map((skill) => getAverageSkillScore(skill))
  ];
  const ecosystemScore = scores.length > 0
    ? Math.round(scores.reduce((total, score) => total + score, 0) / scores.length)
    : 0;

  return {
    organization,
    profile,
    models: organizationModels,
    datasets: organizationDatasets,
    skills: organizationSkills,
    ecosystemScore
  };
}

export function listOrganizationProfiles(): OrganizationDirectoryEntry[] {
  return organizations.map((organization) => {
    const catalog = getOrganizationCatalog(organization.slug);
    const profile = getOrganizationProfile(organization.slug);

    return {
      ...organization,
      ...profile,
      modelCount: catalog?.models.length ?? 0,
      datasetCount: catalog?.datasets.length ?? 0,
      skillCount: catalog?.skills.length ?? 0,
      ecosystemScore: catalog?.ecosystemScore ?? 0
    };
  });
}

export function getSkillPackage(slug: string) {
  return skillPackages[slug];
}

export function getSkillManifest(slug: string): SkillManifest | null {
  const skill = getSkillBySlug(slug);
  const skillPackage = getSkillPackage(slug);

  if (!skill || !skillPackage) {
    return null;
  }

  return {
    schemaVersion: "skill.openmodelhub/v1",
    slug: skill.slug,
    name: skill.name,
    version: skillPackage.latestVersion,
    organization: skill.organization,
    packageName: skillPackage.packageName,
    repositoryUrl: skillPackage.repositoryUrl,
    manifestPath: skillPackage.manifestPath,
    entrypoint: skillPackage.entrypoint,
    license: skill.license,
    runtimes: skill.runtimes,
    categories: skill.categories,
    capabilities: skill.capabilities,
    supportedModels: skill.supportedModels,
    relatedDatasets: skill.relatedDatasets,
    quickstart: skill.quickstart,
    inputs: skillPackage.inputs,
    outputs: skillPackage.outputs,
    artifacts: skill.artifacts,
    releases: skillPackage.releases
  };
}

export function filterSkills(filters: CatalogFilters) {
  const organizationName = resolveOrganizationName(filters.organization);

  return skills.filter((skill) => {
    const matchesOrganization = !organizationName || skill.organization === organizationName;
    const matchesCategory = !filters.category || skill.categories.includes(filters.category);
    const matchesRuntime = !filters.runtime || skill.runtimes.includes(filters.runtime);
    const matchesModel = !filters.model || skill.supportedModels.includes(filters.model);
    const queryMatch = matchesQuery(
      [skill.name, skill.organization, skill.summary, ...skill.categories, ...skill.runtimes],
      filters.q
    );

    return matchesOrganization && matchesCategory && matchesRuntime && matchesModel && queryMatch;
  });
}

export function filterOrganizations(filters: CatalogFilters) {
  return listOrganizationProfiles().filter((organization) => {
    const matchesFocus = !filters.focus || organization.focus === filters.focus;
    const queryMatch = matchesQuery(
      [
        organization.name,
        organization.focus,
        organization.summary,
        organization.mission,
        organization.community,
        ...organization.regions
      ],
      filters.q
    );

    return matchesFocus && queryMatch;
  });
}

export function filterCatalog(filters: CatalogFilters) {
  const organizationName = resolveOrganizationName(filters.organization);
  const normalizedType = normalize(filters.type);
  const limit = filters.limit && filters.limit > 0 ? filters.limit : undefined;

  const filteredModels = models.filter((model) => {
    const matchesOrganization = !organizationName || model.organization === organizationName;
    const matchesTask = !filters.task || model.tasks.includes(filters.task);
    const queryMatch = matchesQuery(
      [model.name, model.organization, model.summary, ...model.tasks, ...model.modalities],
      filters.q
    );

    return matchesOrganization && matchesTask && queryMatch;
  });

  const filteredDatasets = datasets.filter((dataset) => {
    const matchesOrganization = !organizationName || dataset.organization === organizationName;
    const queryMatch = matchesQuery(
      [dataset.name, dataset.organization, dataset.summary, dataset.provenance, ...dataset.domains],
      filters.q
    );

    return matchesOrganization && queryMatch;
  });

  const filteredSkills = filterSkills(filters);
  const filteredOrganizations = filterOrganizations(filters);
  const filteredBenchmarks = benchmarkRows.filter((row) => {
    const matchesOrganization = !organizationName || row.organization === organizationName;
    const queryMatch = matchesQuery([row.model, row.organization], filters.q);

    return matchesOrganization && queryMatch;
  });

  const includeModels = !normalizedType || normalizedType === "model" || normalizedType === "models";
  const includeDatasets = !normalizedType || normalizedType === "dataset" || normalizedType === "datasets";
  const includeSkills = !normalizedType || normalizedType === "skill" || normalizedType === "skills";
  const includeOrganizations = !normalizedType || normalizedType === "organization" || normalizedType === "organizations";

  const applyLimit = <T>(items: T[]) => (limit ? items.slice(0, limit) : items);

  return {
    models: includeModels ? applyLimit(filteredModels) : [],
    datasets: includeDatasets ? applyLimit(filteredDatasets) : [],
    skills: includeSkills ? applyLimit(filteredSkills) : [],
    organizations: includeOrganizations ? applyLimit(filteredOrganizations) : [],
    benchmarks: applyLimit(filteredBenchmarks)
  };
}

export function getLinkedOrganization(skillOrCatalogItem: Skill | { organization: string }) {
  return getOrganizationByName(skillOrCatalogItem.organization);
}
