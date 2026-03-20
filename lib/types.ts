export type AuditStatus = "verified" | "reviewed" | "missing";

export interface AuditDimension {
  key: string;
  label: string;
  score: number;
  status: AuditStatus;
  evidence: string;
  detail: string;
}

export interface EvaluationResult {
  benchmark: string;
  metric: string;
  split: string;
  score: number;
  unit: string;
  rank: number;
}

export interface FileArtifact {
  name: string;
  type: string;
  size: string;
  description: string;
}

export interface TrainingStage {
  title: string;
  summary: string;
}

export interface GovernanceItem {
  label: string;
  value: string;
}

export interface Model {
  slug: string;
  name: string;
  organization: string;
  organizationSlug?: string;
  summary: string;
  description: string;
  modalities: string[];
  tasks: string[];
  params: string;
  contextWindow: string;
  updatedAt: string;
  downloads: string;
  license: string;
  opennessTier: string;
  datasets: string[];
  regions: string[];
  audit: AuditDimension[];
  evaluations: EvaluationResult[];
  trainingRecipe: TrainingStage[];
  governance: GovernanceItem[];
  artifacts: FileArtifact[];
  highlights: string[];
}

export interface Dataset {
  slug: string;
  name: string;
  organization: string;
  organizationSlug?: string;
  summary: string;
  size: string;
  license: string;
  modalities: string[];
  domains: string[];
  documentationScore: number;
  provenance: string;
  updatedAt: string;
  description: string;
  governance: GovernanceItem[];
}

export interface SkillExample {
  title: string;
  scenario: string;
  command: string;
  outcome: string;
}

export interface Skill {
  slug: string;
  name: string;
  organization: string;
  organizationSlug?: string;
  summary: string;
  description: string;
  categories: string[];
  runtimes: string[];
  supportedModels: string[];
  relatedDatasets: string[];
  updatedAt: string;
  installs: string;
  license: string;
  opennessTier: string;
  audit: AuditDimension[];
  quickstart: string[];
  capabilities: string[];
  governance: GovernanceItem[];
  artifacts: FileArtifact[];
  examples: SkillExample[];
}

export interface Organization {
  slug: string;
  name: string;
  focus: string;
  verifiedModels: number;
  verifiedDatasets: number;
  summary: string;
}

export interface OrganizationProfile {
  website: string;
  mission: string;
  community: string;
  founded: string;
  maintainers: number;
  regions: string[];
}

export interface OrganizationDirectoryEntry extends Organization, OrganizationProfile {
  modelCount: number;
  datasetCount: number;
  skillCount: number;
  ecosystemScore: number;
}

export interface OrganizationCatalogSnapshot {
  organization: Organization;
  profile: OrganizationProfile;
  models: Model[];
  datasets: Dataset[];
  skills: Skill[];
  ecosystemScore: number;
}

export interface SkillContractField {
  name: string;
  type: string;
  required: boolean;
  description: string;
}

export interface SkillPackageRelease {
  version: string;
  publishedAt: string;
  changelog: string;
  compatibility: string[];
}

export interface SkillPackage {
  packageName: string;
  latestVersion: string;
  repositoryUrl: string;
  manifestPath: string;
  entrypoint: string;
  maintainers: string[];
  inputs: SkillContractField[];
  outputs: SkillContractField[];
  releases: SkillPackageRelease[];
}

export interface SkillManifest {
  schemaVersion: string;
  slug: string;
  name: string;
  version: string;
  organization: string;
  packageName: string;
  repositoryUrl: string;
  manifestPath: string;
  entrypoint: string;
  license: string;
  runtimes: string[];
  categories: string[];
  capabilities: string[];
  supportedModels: string[];
  relatedDatasets: string[];
  quickstart: string[];
  inputs: SkillContractField[];
  outputs: SkillContractField[];
  artifacts: FileArtifact[];
  releases: SkillPackageRelease[];
}

export interface BenchmarkRow {
  model: string;
  organization: string;
  opennessScore: number;
  mmlu: number;
  humaneval: number;
  mtBench: number;
  halluRate: number;
}
