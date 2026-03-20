import { BenchmarkRow, Dataset, Model, Organization, Skill } from "@/lib/types";

export const models: Model[] = [
  {
    slug: "atlas-7b-instruct",
    name: "Atlas 7B Instruct",
    organization: "Open Frontier Labs",
    summary: "Fully open bilingual instruct model optimized for enterprise copilots and sovereign deployments.",
    description:
      "Atlas 7B Instruct is a production-ready chat model with complete disclosure across training code, pretraining corpus recipes, alignment data, evaluation harnesses, and release weights.",
    modalities: ["Text"],
    tasks: ["Chat", "RAG", "Reasoning"],
    params: "7B",
    contextWindow: "128K",
    updatedAt: "2026-03-01",
    downloads: "182K",
    license: "Apache-2.0 + Open Data Commons Attribution",
    opennessTier: "L3 Fully Open",
    datasets: ["atlas-corpus-v2", "civic-dialogue-open"],
    regions: ["Global", "China-ready", "EU-ready"],
    audit: [
      {
        key: "code",
        label: "Training Code",
        score: 100,
        status: "verified",
        evidence: "Complete trainer, data pipeline, and inference stack published.",
        detail: "Repository contains pretraining, SFT, DPO, tokenizer, eval, and deployment manifests."
      },
      {
        key: "weights",
        label: "Weights",
        score: 100,
        status: "verified",
        evidence: "Base + instruct checkpoints and optimizer states mirrored.",
        detail: "BF16, INT8, and GGUF exports are available with SHA256 checksums."
      },
      {
        key: "data",
        label: "Training Data",
        score: 96,
        status: "verified",
        evidence: "Open corpus manifests and cleaned training shards released.",
        detail: "Raw source lists, cleaning rules, dedupe hashes, and redaction policies are documented."
      },
      {
        key: "license",
        label: "Licensing",
        score: 98,
        status: "verified",
        evidence: "Code, weights, and data licenses are explicitly separated.",
        detail: "Commercial usage, redistribution, and attribution obligations are machine-readable."
      },
      {
        key: "reproducibility",
        label: "Reproducibility",
        score: 92,
        status: "reviewed",
        evidence: "Recipe reproduces 98.4% benchmark parity on 256 H100-equivalent GPUs.",
        detail: "Infra templates, seeds, and expected metric deltas are published."
      }
    ],
    evaluations: [
      { benchmark: "MMLU", metric: "accuracy", split: "5-shot", score: 71.8, unit: "%", rank: 2 },
      { benchmark: "MT-Bench", metric: "score", split: "judge-v2", score: 8.4, unit: "/10", rank: 1 },
      { benchmark: "TruthfulQA", metric: "mc2", split: "default", score: 58.7, unit: "%", rank: 2 }
    ],
    trainingRecipe: [
      {
        title: "Pretraining",
        summary: "3.6T open tokens across academic, technical, legal, and multilingual web corpora with aggressive provenance filtering."
      },
      {
        title: "Supervised Alignment",
        summary: "4.8M conversation pairs sourced from open instruction datasets, synthetic self-play, and domain experts."
      },
      {
        title: "Preference Optimization",
        summary: "Direct preference optimization with 280K transparent preference pairs and full annotation rubric release."
      }
    ],
    governance: [
      { label: "PII policy", value: "Regex + model-assisted redaction with manual audits on high-risk shards." },
      { label: "Geo coverage", value: "English 52%, Chinese 19%, European languages 21%, others 8%." },
      { label: "Safety notes", value: "Model card includes misuse, jailbreak, and low-resource language failure analysis." }
    ],
    artifacts: [
      { name: "atlas-7b-base.bf16", type: "weights", size: "13.4 GB", description: "Base checkpoint for continued pretraining." },
      { name: "atlas-7b-instruct.bf16", type: "weights", size: "13.6 GB", description: "Instruction-tuned flagship checkpoint." },
      { name: "atlas-tokenizer-v2", type: "tokenizer", size: "95 MB", description: "Tokenizer merges, vocab, and normalization rules." },
      { name: "atlas-train-recipe", type: "code", size: "2.4 MB", description: "YAML recipes and launcher configs for reproducibility." }
    ],
    highlights: [
      "Full training data release with lineage manifests",
      "Enterprise-friendly license separation",
      "Production-focused instruction quality with multilingual coverage"
    ]
  },
  {
    slug: "polaris-code-15b",
    name: "Polaris Code 15B",
    organization: "Commons Compute",
    summary: "Open code model with transparent data provenance, benchmark harnesses, and repo-level dedupe metadata.",
    description:
      "Polaris Code 15B targets agentic IDE tooling and code review workflows with fully disclosed code-heavy training recipes and evaluation traces.",
    modalities: ["Text", "Code"],
    tasks: ["Code Generation", "Code Review", "Agents"],
    params: "15B",
    contextWindow: "64K",
    updatedAt: "2026-02-19",
    downloads: "96K",
    license: "Apache-2.0 + OpenRAIL-Data",
    opennessTier: "L3 Fully Open",
    datasets: ["forge-stack-open", "atlas-corpus-v2"],
    regions: ["Global", "US", "India"],
    audit: [
      {
        key: "code",
        label: "Training Code",
        score: 100,
        status: "verified",
        evidence: "Data curation, packing, and trainer code are complete and reproducible.",
        detail: "The repository includes exact dependency locks and distributed launch configs."
      },
      {
        key: "weights",
        label: "Weights",
        score: 100,
        status: "verified",
        evidence: "Every published variant includes checksum manifests and signed release notes.",
        detail: "Base, instruct, and tool-use variants are mirrored in multiple formats."
      },
      {
        key: "data",
        label: "Training Data",
        score: 94,
        status: "verified",
        evidence: "Repo-level licenses and exclusion sets are bundled with the corpus release.",
        detail: "Open source code snapshots, issue threads, tests, and documentation are versioned."
      },
      {
        key: "license",
        label: "Licensing",
        score: 97,
        status: "verified",
        evidence: "Code and data licensing conflicts are surfaced in model card governance notes.",
        detail: "Exported machine-readable SBOM supports procurement and legal review."
      },
      {
        key: "reproducibility",
        label: "Reproducibility",
        score: 95,
        status: "verified",
        evidence: "Third-party community rerun reproduced benchmark deltas within tolerance.",
        detail: "Full eval harnesses and harness seeds are part of the release."
      }
    ],
    evaluations: [
      { benchmark: "HumanEval", metric: "pass@1", split: "default", score: 64.2, unit: "%", rank: 1 },
      { benchmark: "MBPP", metric: "pass@1", split: "default", score: 71.9, unit: "%", rank: 1 },
      { benchmark: "SWE-lite", metric: "resolution", split: "verified", score: 28.4, unit: "%", rank: 1 }
    ],
    trainingRecipe: [
      {
        title: "Corpus assembly",
        summary: "Public repositories filtered by permissive licensing, test density, issue quality, and malware heuristics."
      },
      {
        title: "Curriculum tuning",
        summary: "Multi-stage schedule alternating synthesis, repair, explanation, and diff prediction tasks."
      },
      {
        title: "Tool-use posttraining",
        summary: "Transparent agent trajectories for retrieval, static analysis, and unit test execution."
      }
    ],
    governance: [
      { label: "Exclusions", value: "Copyleft-incompatible or unknown-license repos removed before packing." },
      { label: "Security", value: "Malware heuristics, secret scanning, and dependency risk flags released with each shard." },
      { label: "Human review", value: "Random samples from all top languages audited by maintainers every release." }
    ],
    artifacts: [
      { name: "polaris-code-15b.bf16", type: "weights", size: "28.8 GB", description: "Full precision checkpoint with tool-use heads." },
      { name: "polaris-code-15b-int8", type: "weights", size: "15.1 GB", description: "INT8 deployment-optimized export." },
      { name: "forge-stack-open-v1", type: "dataset", size: "6.2 TB", description: "Exact training snapshot manifest and curated shards." },
      { name: "polaris-eval-harness", type: "code", size: "1.1 MB", description: "Benchmark scripts and dataset adapters." }
    ],
    highlights: [
      "Transparent code corpus provenance",
      "Benchmark traces included for every release",
      "Tool-use alignment optimized for developer workflows"
    ]
  },
  {
    slug: "orion-vlm-9b",
    name: "Orion VLM 9B",
    organization: "Open Vision Guild",
    summary: "Vision-language model with open image-text data, caption filters, and multilingual multimodal evaluation tracks.",
    description:
      "Orion VLM 9B offers document understanding, chart QA, and multimodal chat while publishing the full dataset lineage, image source policy, and alignment stack.",
    modalities: ["Text", "Vision"],
    tasks: ["VQA", "OCR", "Multimodal Chat"],
    params: "9B",
    contextWindow: "32K + 8 images",
    updatedAt: "2026-02-25",
    downloads: "74K",
    license: "Apache-2.0 + CC-BY-4.0",
    opennessTier: "L3 Fully Open",
    datasets: ["vision-dialogue-open", "atlas-corpus-v2"],
    regions: ["Global", "Latin America", "SEA"],
    audit: [
      {
        key: "code",
        label: "Training Code",
        score: 99,
        status: "verified",
        evidence: "Image encoder, projector, and chat training pipeline are released.",
        detail: "Preprocessing and augmentation configs are aligned with released weights."
      },
      {
        key: "weights",
        label: "Weights",
        score: 100,
        status: "verified",
        evidence: "Image encoder, connector, and language backbone checkpoints are downloadable.",
        detail: "Vision tower initialization and finetune deltas are packaged separately."
      },
      {
        key: "data",
        label: "Training Data",
        score: 93,
        status: "verified",
        evidence: "Open image-text dataset bundle includes alt-text source tags and removal API.",
        detail: "All sources expose provenance, license, and recrawl timestamps."
      },
      {
        key: "license",
        label: "Licensing",
        score: 96,
        status: "verified",
        evidence: "Image and text sources keep original license attribution in the manifest.",
        detail: "Commercial compatibility is documented by source class."
      },
      {
        key: "reproducibility",
        label: "Reproducibility",
        score: 91,
        status: "reviewed",
        evidence: "Community reruns reproduced chart QA and OCR deltas within 1.6 points.",
        detail: "Synthetic caption generation seeds and prompts are provided."
      }
    ],
    evaluations: [
      { benchmark: "MMMU", metric: "accuracy", split: "validation", score: 51.4, unit: "%", rank: 1 },
      { benchmark: "ChartQA", metric: "accuracy", split: "test", score: 78.6, unit: "%", rank: 1 },
      { benchmark: "DocVQA", metric: "ANLS", split: "test", score: 84.2, unit: "%", rank: 2 }
    ],
    trainingRecipe: [
      {
        title: "Vision corpus",
        summary: "Open image-text pairs filtered by attribution availability, sensitive content classifiers, and dedupe on perceptual hashes."
      },
      {
        title: "Instruction mixing",
        summary: "Document QA, chart reasoning, grounding, OCR, and image-safe chat tasks balanced via curriculum schedules."
      },
      {
        title: "Multilingual alignment",
        summary: "Synthetic and human QA in six languages with released annotation templates."
      }
    ],
    governance: [
      { label: "Image sourcing", value: "Only sources with redistribution-compatible licenses are retained." },
      { label: "Removal policy", value: "Manifest-level takedown workflow with tombstones and downstream notices." },
      { label: "Bias review", value: "Protected-attribute sampling audits released for OCR and people-centric tasks." }
    ],
    artifacts: [
      { name: "orion-vlm-9b.bf16", type: "weights", size: "18.9 GB", description: "Vision-language checkpoint for research and deployment." },
      { name: "orion-projector-v2", type: "weights", size: "420 MB", description: "Connector weights for multimodal fusion." },
      { name: "vision-dialogue-open", type: "dataset", size: "2.9 TB", description: "Open image-text and multimodal instruction bundle." },
      { name: "orion-vision-recipes", type: "code", size: "3.1 MB", description: "Augmentation, packing, and evaluation recipes." }
    ],
    highlights: [
      "Open multimodal data pipeline",
      "Strong document and chart performance",
      "Explicit image-source and removal governance"
    ]
  }
];

export const datasets: Dataset[] = [
  {
    slug: "atlas-corpus-v2",
    name: "Atlas Corpus v2",
    organization: "Open Frontier Labs",
    summary: "Multilingual text corpus with source-level licensing, redaction logs, and dedupe manifests.",
    size: "3.6T tokens",
    license: "ODC-BY-1.0",
    modalities: ["Text"],
    domains: ["Web", "Academic", "Legal", "Public sector"],
    documentationScore: 97,
    provenance: "Source manifests, crawl timestamps, license classes, and removal records published.",
    updatedAt: "2026-02-26",
    description:
      "Atlas Corpus v2 is the core text training dataset for several fully open models, with a heavy emphasis on provenance transparency and redaction controls.",
    governance: [
      { label: "PII handling", value: "Hybrid redaction pipeline with regex, classifiers, and 1% manual spot checks." },
      { label: "Data lineage", value: "Every shard points back to source URL, fetch date, and transformation chain." },
      { label: "Takedowns", value: "Public takedown list and delta patches are shipped monthly." }
    ]
  },
  {
    slug: "forge-stack-open",
    name: "Forge Stack Open",
    organization: "Commons Compute",
    summary: "Open software corpus with repo licenses, commit windows, security scans, and issue-linked metadata.",
    size: "6.2 TB",
    license: "OpenRAIL-Data",
    modalities: ["Code", "Text"],
    domains: ["Software", "Documentation", "Issues"],
    documentationScore: 95,
    provenance: "Snapshot manifests include repo hash, branch, commit date, language mix, and licensing class.",
    updatedAt: "2026-02-17",
    description:
      "Forge Stack Open is curated for code reasoning and software agents, bundling repositories, tests, issues, PR discussions, and documentation into a reproducible release.",
    governance: [
      { label: "Secret scanning", value: "All shards pass token, credential, and private-key detection before release." },
      { label: "License policy", value: "Permissive and review-cleared sources only; unknown licenses are excluded." },
      { label: "Security notes", value: "Malware and exploit examples are tagged for downstream filtering." }
    ]
  },
  {
    slug: "vision-dialogue-open",
    name: "Vision Dialogue Open",
    organization: "Open Vision Guild",
    summary: "Multimodal instruction dataset with document, chart, OCR, and conversational image grounding tasks.",
    size: "980M image-text pairs + 24M instructions",
    license: "CC-BY-4.0",
    modalities: ["Vision", "Text"],
    domains: ["Documents", "Charts", "Grounding", "Education"],
    documentationScore: 94,
    provenance: "Each image entry includes source family, license class, recrawl status, and removal token.",
    updatedAt: "2026-02-21",
    description:
      "Vision Dialogue Open provides a fully attributed multimodal training bundle aimed at transparent document and visual reasoning research.",
    governance: [
      { label: "Attribution", value: "Original creator and license metadata are preserved at row level." },
      { label: "Content safety", value: "Sensitive image classes filtered and separately documented for transparency." },
      { label: "Opt-out workflow", value: "Asset removal requests propagate to derivative instruction rows." }
    ]
  }
];

export const organizations: Organization[] = [
  {
    slug: "open-frontier-labs",
    name: "Open Frontier Labs",
    focus: "Multilingual foundation models",
    verifiedModels: 1,
    verifiedDatasets: 2,
    summary: "Research group focused on sovereign, fully open text models and public-sector deployment readiness."
  },
  {
    slug: "commons-compute",
    name: "Commons Compute",
    focus: "Code and agent models",
    verifiedModels: 1,
    verifiedDatasets: 1,
    summary: "Open infrastructure team building transparent code models, software corpora, and evaluation harnesses."
  },
  {
    slug: "open-vision-guild",
    name: "Open Vision Guild",
    focus: "Multimodal openness",
    verifiedModels: 1,
    verifiedDatasets: 1,
    summary: "Consortium shipping fully attributed multimodal datasets and auditable image-language models."
  }
];

export const benchmarkRows: BenchmarkRow[] = [
  {
    model: "Polaris Code 15B",
    organization: "Commons Compute",
    opennessScore: 97,
    mmlu: 69.1,
    humaneval: 64.2,
    mtBench: 7.9,
    halluRate: 5.8
  },
  {
    model: "Atlas 7B Instruct",
    organization: "Open Frontier Labs",
    opennessScore: 97,
    mmlu: 71.8,
    humaneval: 41.7,
    mtBench: 8.4,
    halluRate: 4.9
  },
  {
    model: "Orion VLM 9B",
    organization: "Open Vision Guild",
    opennessScore: 96,
    mmlu: 64.4,
    humaneval: 28.3,
    mtBench: 8.1,
    halluRate: 6.1
  }
];

export const skills: Skill[] = [
  {
    slug: "release-readiness-auditor",
    name: "Release Readiness Auditor",
    organization: "Open Frontier Labs",
    summary: "Open-source reviewer skill that validates whether a model release ships code, data, weights, licenses, and reproducibility traces together.",
    description:
      "Release Readiness Auditor is a reusable skill package for pre-publish review. It inspects release manifests, checks that openness evidence is present, and emits a structured pass/fail handoff for operators.",
    categories: ["Review Ops", "Governance"],
    runtimes: ["Codex CLI", "TypeScript"],
    supportedModels: ["atlas-7b-instruct", "polaris-code-15b"],
    relatedDatasets: ["atlas-corpus-v2"],
    updatedAt: "2026-03-08",
    installs: "14.2K",
    license: "Apache-2.0",
    opennessTier: "L3 Fully Open",
    audit: [
      {
        key: "code",
        label: "Source code",
        score: 100,
        status: "verified",
        evidence: "Workflow logic, schemas, and install scripts are public.",
        detail: "Builders can audit every check the skill performs before trusting it in a release pipeline."
      },
      {
        key: "spec",
        label: "Skill spec",
        score: 98,
        status: "verified",
        evidence: "Manifest, capability map, and input-output contract are versioned.",
        detail: "The skill ships a machine-readable contract for invocation, expected artifacts, and policy checks."
      },
      {
        key: "examples",
        label: "Examples",
        score: 96,
        status: "verified",
        evidence: "Includes sample release bundles and passing/failing audit runs.",
        detail: "Maintainers can replay the same examples locally to validate behavior across updates."
      },
      {
        key: "license",
        label: "Licensing",
        score: 100,
        status: "verified",
        evidence: "Permissive code license with separate example-data terms.",
        detail: "Code, fixtures, and generated outputs are clearly licensed instead of bundled under one vague label."
      },
      {
        key: "reproducibility",
        label: "Reproducibility",
        score: 93,
        status: "reviewed",
        evidence: "Skill runs produce stable audit outputs from the same submission manifest and evidence set.",
        detail: "Release operators get deterministic review summaries, expected warnings, and example traces."
      }
    ],
    quickstart: [
      "git clone https://example.com/open-frontier-labs/release-readiness-auditor",
      "cd release-readiness-auditor && npm install",
      "npx auditor run --manifest manifests/atlas-7b-instruct.json"
    ],
    capabilities: [
      "Checks code, data, weight, and license completeness before publish",
      "Produces machine-readable pass/fail summaries for review dashboards",
      "Bundles replayable fixtures for policy and release-regression testing"
    ],
    governance: [
      { label: "Approval policy", value: "Every rule change requires fixture updates and before/after output review." },
      { label: "Failure mode", value: "Soft-fails missing evidence and emits explicit next-action guidance for operators." },
      { label: "Community model", value: "External maintainers can propose new checks with documented policy rationale." }
    ],
    artifacts: [
      { name: "skill-manifest.json", type: "manifest", size: "18 KB", description: "Entry points, permissions, and config contract." },
      { name: "fixtures/open-release-bundle", type: "examples", size: "3.2 MB", description: "Replayable passing release bundle used in CI." },
      { name: "reports/sample-audit.json", type: "output", size: "11 KB", description: "Reference audit output for diff-based verification." }
    ],
    examples: [
      {
        title: "Pre-publish audit",
        scenario: "Run before publishing a new text model to catch missing artifacts.",
        command: "npx auditor run --manifest manifests/atlas-7b-instruct.json",
        outcome: "Generates a structured audit summary with required blockers and recommended follow-up."
      },
      {
        title: "Regression check in CI",
        scenario: "Validate that rule changes do not silently weaken openness requirements.",
        command: "npm test -- fixtures/open-release-bundle",
        outcome: "Diffs the latest output against committed policy snapshots."
      }
    ]
  },
  {
    slug: "multilingual-eval-orchestrator",
    name: "Multilingual Eval Orchestrator",
    organization: "Commons Compute",
    summary: "Reusable evaluation skill that runs transparent multilingual benchmark suites and publishes reproducible traces for open model releases.",
    description:
      "Multilingual Eval Orchestrator standardizes capability benchmarking across text and code releases. It connects open harnesses, prompt sets, and reporting templates into one repeatable skill package.",
    categories: ["Evaluation", "Benchmarks"],
    runtimes: ["Python", "Codex CLI"],
    supportedModels: ["atlas-7b-instruct", "polaris-code-15b", "orion-vlm-9b"],
    relatedDatasets: ["atlas-corpus-v2", "forge-stack-open"],
    updatedAt: "2026-03-06",
    installs: "9.6K",
    license: "Apache-2.0 + CC-BY-4.0 eval prompts",
    opennessTier: "L3 Fully Open",
    audit: [
      {
        key: "code",
        label: "Harness code",
        score: 100,
        status: "verified",
        evidence: "Runner, prompt templates, metric adapters, and aggregation logic are published.",
        detail: "Every benchmark step is inspectable and patchable by the community."
      },
      {
        key: "data",
        label: "Prompt and task assets",
        score: 94,
        status: "verified",
        evidence: "Prompt packs and evaluation splits are openly licensed with lineage notes.",
        detail: "Users can recreate the exact task mix instead of relying on opaque hosted leaderboards."
      },
      {
        key: "examples",
        label: "Run recipes",
        score: 97,
        status: "verified",
        evidence: "Ships benchmark manifests for text, code, and multilingual chat evaluations.",
        detail: "Teams can fork the same recipes to compare releases on a level playing field."
      },
      {
        key: "license",
        label: "License separation",
        score: 96,
        status: "verified",
        evidence: "Harness code and prompt assets carry separate distribution terms.",
        detail: "Commercial and academic adopters can see which pieces have which obligations."
      },
      {
        key: "reproducibility",
        label: "Trace reproducibility",
        score: 91,
        status: "reviewed",
        evidence: "Example traces include seeds, environment hashes, and known drift bands.",
        detail: "Benchmark reruns stay within documented variance windows across machines."
      }
    ],
    quickstart: [
      "git clone https://example.com/commons-compute/multilingual-eval-orchestrator",
      "cd multilingual-eval-orchestrator && pip install -e .",
      "python -m eval_orchestrator run --model atlas-7b-instruct --suite multilingual-chat-v1"
    ],
    capabilities: [
      "Runs benchmark suites with open prompt packs and transparent metric logic",
      "Publishes portable JSON summaries and raw traces for public audit pages",
      "Supports text, code, and multimodal-ready evaluation recipes"
    ],
    governance: [
      { label: "Leaderboard policy", value: "Scores are accepted only when raw traces and environment hashes are attached." },
      { label: "Prompt updates", value: "Prompt packs are versioned and changelogged to avoid silent leaderboard drift." },
      { label: "Community review", value: "New tasks require a reproducibility note and openly licensed example run." }
    ],
    artifacts: [
      { name: "suites/multilingual-chat-v1.yaml", type: "suite", size: "24 KB", description: "Versioned suite definition for multilingual chat evaluation." },
      { name: "traces/sample-run.jsonl", type: "trace", size: "8.6 MB", description: "Example trace bundle with prompts, outputs, and metrics." },
      { name: "reports/summary-schema.json", type: "schema", size: "9 KB", description: "Schema for portable result exports." }
    ],
    examples: [
      {
        title: "Public benchmark run",
        scenario: "Generate reproducible traces before posting a new model score.",
        command: "python -m eval_orchestrator run --model atlas-7b-instruct --suite multilingual-chat-v1",
        outcome: "Writes portable JSON summaries and raw trace bundles for public verification."
      },
      {
        title: "Cross-model comparison",
        scenario: "Compare two open models with the exact same prompt assets.",
        command: "python -m eval_orchestrator compare --left atlas-7b-instruct --right polaris-code-15b",
        outcome: "Produces diff tables with variance notes and run metadata."
      }
    ]
  },
  {
    slug: "dataset-lineage-keeper",
    name: "Dataset Lineage Keeper",
    organization: "Open Vision Guild",
    summary: "Open-source skill for dataset lineage tracking, takedown propagation, and manifest integrity across multimodal releases.",
    description:
      "Dataset Lineage Keeper helps organizations publish reusable lineage maps for open datasets and keep downstream packs synchronized when assets are removed, corrected, or relicensed.",
    categories: ["Data Ops", "Governance"],
    runtimes: ["TypeScript", "Python"],
    supportedModels: ["orion-vlm-9b"],
    relatedDatasets: ["vision-dialogue-open"],
    updatedAt: "2026-03-04",
    installs: "6.1K",
    license: "MIT + CC-BY-4.0 examples",
    opennessTier: "L3 Fully Open",
    audit: [
      {
        key: "code",
        label: "Pipeline code",
        score: 100,
        status: "verified",
        evidence: "Manifest builders, lineage validators, and takedown propagation jobs are public.",
        detail: "Teams can inspect how lineage graphs and takedown cascades are computed."
      },
      {
        key: "data",
        label: "Lineage assets",
        score: 95,
        status: "verified",
        evidence: "Example manifests, source attribution tables, and takedown fixtures are released.",
        detail: "Community maintainers can test policy changes against real lineage examples."
      },
      {
        key: "spec",
        label: "Manifest schema",
        score: 97,
        status: "verified",
        evidence: "Manifest schema and validation rules are versioned.",
        detail: "Downstream tooling can rely on stable dataset lineage contracts."
      },
      {
        key: "license",
        label: "Asset licensing",
        score: 94,
        status: "reviewed",
        evidence: "Separates code license from example asset bundles and attribution tables.",
        detail: "Users can adopt the tooling without inheriting unrelated asset restrictions."
      },
      {
        key: "reproducibility",
        label: "Propagation replay",
        score: 92,
        status: "reviewed",
        evidence: "Replay logs show which samples were removed and why across derived packs.",
        detail: "Operators can verify that downstream training packs match the published takedown state."
      }
    ],
    quickstart: [
      "git clone https://example.com/open-vision-guild/dataset-lineage-keeper",
      "cd dataset-lineage-keeper && npm install",
      "npm run lineage:build -- manifests/vision-dialogue-open.json"
    ],
    capabilities: [
      "Builds lineage manifests and derived-pack dependency maps",
      "Replays takedown propagation into downstream dataset slices",
      "Exports public audit logs for dataset governance and trust reports"
    ],
    governance: [
      { label: "Takedown policy", value: "Every asset removal generates a replayable propagation log and reviewer note." },
      { label: "Attribution policy", value: "Manifest rows retain upstream license and source attribution through every derived pack." },
      { label: "Community input", value: "External users can file lineage corrections with reproducer fixtures." }
    ],
    artifacts: [
      { name: "schemas/lineage-manifest.json", type: "schema", size: "12 KB", description: "Schema for open lineage manifests and derived-pack references." },
      { name: "logs/takedown-replay.ndjson", type: "log", size: "1.8 MB", description: "Replayable takedown propagation log for sample dataset revisions." },
      { name: "examples/vision-dialogue-open", type: "fixture", size: "6.4 MB", description: "Example dataset manifest and lineage bundle." }
    ],
    examples: [
      {
        title: "Lineage graph refresh",
        scenario: "Rebuild lineage metadata after a new dataset revision lands.",
        command: "npm run lineage:build -- manifests/vision-dialogue-open.json",
        outcome: "Outputs an updated graph with source provenance and derived-pack edges."
      },
      {
        title: "Takedown replay",
        scenario: "Verify that a removed asset disappears from every downstream pack.",
        command: "python scripts/replay_takedown.py --manifest manifests/vision-dialogue-open.json --asset asset-1042",
        outcome: "Produces a before/after propagation log for reviewer verification."
      }
    ]
  }
];

export function getModelBySlug(slug: string) {
  return models.find((model) => model.slug === slug);
}

export function getDatasetBySlug(slug: string) {
  return datasets.find((dataset) => dataset.slug === slug);
}

export function getSkillBySlug(slug: string) {
  return skills.find((skill) => skill.slug === slug);
}

export function getAverageAuditScore(model: Model) {
  return Math.round(
    model.audit.reduce((total, item) => total + item.score, 0) / model.audit.length
  );
}

export function getAverageSkillScore(skill: Skill) {
  return Math.round(
    skill.audit.reduce((total, item) => total + item.score, 0) / skill.audit.length
  );
}

export function getCatalogStats() {
  return {
    models: models.length,
    datasets: datasets.length,
    skills: skills.length,
    organizations: organizations.length,
    audits: models.length + datasets.length + skills.length
  };
}
