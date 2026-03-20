import type { Model, Skill } from "@/lib/types";
import { getPublishedModelBySlug, listPublishedModels } from "@/lib/model-resources";
import { getPublishedSkillBySlug, getPublishedSkillPackage, listPublishedSkills } from "@/lib/skill-resources";

export type DeploymentEnvVar = {
  key: string;
  value: string;
  description: string;
};

export type DeploymentLink = {
  label: string;
  href: string;
  description: string;
};

export type DeploymentPreset = {
  id: string;
  label: string;
  runtime: string;
  recommended?: boolean;
  summary: string;
  useCase: string;
  infrastructure: string;
  ports: string[];
  env: DeploymentEnvVar[];
  commands: string[];
  healthcheck: string;
  verifyCommand: string;
  manifestLabel?: string;
  manifest?: string;
  notes: string[];
};

export type DeploymentBundle = {
  kind: "model" | "skill";
  slug: string;
  title: string;
  summary: string;
  apiPath: string;
  studioHref: string;
  presets: DeploymentPreset[];
  relatedLinks: DeploymentLink[];
};

export type DeploymentManifestFile = {
  label: string;
  path: string;
  content: string;
};

export type DeploymentPreflightCheck = {
  id: string;
  label: string;
  command: string;
  expectation: string;
  severity: "required" | "recommended";
};

export type DeploymentTargetAdapter = {
  id: string;
  label: string;
  summary: string;
  recommended?: boolean;
  launchCommand: string;
  manifests: string[];
  notes: string[];
};

export type DeploymentStackResource = {
  slug: string;
  title: string;
  href: string;
  presetId: string;
  presetLabel: string;
  runtime: string;
};

export type DeploymentStackBlueprint = {
  title: string;
  summary: string;
  apiPath: string;
  endpointBase: string;
  model: DeploymentStackResource;
  skill: DeploymentStackResource | null;
  env: DeploymentEnvVar[];
  commands: string[];
  targetAdapters: DeploymentTargetAdapter[];
  preflightChecks: DeploymentPreflightCheck[];
  healthchecks: string[];
  verifyCommands: string[];
  manifests: DeploymentManifestFile[];
  notes: string[];
};

function parseContextWindowTokens(contextWindow: string) {
  const match = contextWindow.match(/(\d+)\s*K/i);

  if (!match) {
    return 8192;
  }

  return Number(match[1]) * 1024;
}

function parseParamsBillions(params: string) {
  const match = params.match(/(\d+(?:\.\d+)?)/);

  if (!match) {
    return 7;
  }

  return Number(match[1]);
}

function extractInstallCommand(command?: string) {
  if (!command) {
    return "npm install";
  }

  const segments = command.split("&&");
  return segments[segments.length - 1].trim();
}

function templateSkillCommand(command: string, replacements: Record<string, string>) {
  let nextCommand = command;

  for (const [source, replacement] of Object.entries(replacements)) {
    nextCommand = nextCommand.replace(source, replacement);
  }

  nextCommand = nextCommand.replace(/manifests\/[a-z0-9-_.]+/gi, "$INPUT_PATH");
  nextCommand = nextCommand.replace(/fixtures\/[a-z0-9-_.\/]+/gi, "$INPUT_PATH");

  return nextCommand;
}

function getModelWeightRoot(slug: string) {
  return `/srv/open-models/${slug}`;
}

export function getModelDeploymentBundleForModel(model: Model, compatibleSkillsInput: Skill[] = []): DeploymentBundle {
  const contextTokens = parseContextWindowTokens(model.contextWindow);
  const paramsBillions = parseParamsBillions(model.params);
  const tensorParallelSize = paramsBillions >= 13 ? 2 : 1;
  const localRecommended = paramsBillions <= 9;
  const weightRoot = getModelWeightRoot(model.slug);
  const compatibleSkills = compatibleSkillsInput.filter((skill) => skill.supportedModels.includes(model.slug)).slice(0, 3);

  return {
    kind: "model",
    slug: model.slug,
    title: model.name,
    summary:
      "Turn a verified open release into a working local runtime or API surface without rebuilding the deployment recipe from scratch.",
    apiPath: `/api/models/${model.slug}/deploy`,
    studioHref: `/deploy?model=${model.slug}`,
    relatedLinks: compatibleSkills.map((skill) => ({
      label: skill.name,
      href: `/skills/${skill.slug}`,
      description: `Compatible ${skill.categories.join(" / ")} workflow for this model.`
    })),
    presets: [
      {
        id: "workstation",
        label: "Workstation bring-up",
        runtime: "Ollama + GGUF",
        recommended: localRecommended,
        summary: "Fastest path for local validation, demos, and operator dry-runs on a single workstation.",
        useCase: "Prototype locally before promoting the release into a shared API tier.",
        infrastructure: paramsBillions <= 9 ? "Apple Silicon or 1x 16–24 GB GPU workstation" : "1x 24–48 GB GPU workstation for quantized local runs",
        ports: ["11434/tcp"],
        env: [
          {
            key: "OLLAMA_HOST",
            value: "0.0.0.0:11434",
            description: "Expose the local model runtime to teammates or local tools."
          },
          {
            key: "OLLAMA_NUM_CTX",
            value: String(contextTokens),
            description: "Match the published context window when the local machine can support it."
          }
        ],
        commands: [
          `mkdir -p deployments/${model.slug}`,
          `OLLAMA_HOST=0.0.0.0:11434 ollama create ${model.slug} -f deployments/${model.slug}/Modelfile`,
          `ollama run ${model.slug}`
        ],
        healthcheck: "curl http://127.0.0.1:11434/api/tags",
        verifyCommand: `curl http://127.0.0.1:11434/api/generate -d '{"model":"${model.slug}","prompt":"Summarize your deployment status in one sentence."}'`,
        manifestLabel: "Modelfile",
        manifest: `FROM ${weightRoot}/${model.slug}.gguf
PARAMETER num_ctx ${contextTokens}
PARAMETER temperature 0.2
SYSTEM You are ${model.name}, deployed from a locally verified open artifact bundle.`,
        notes: [
          "Save the Modelfile below before running the create command.",
          "Use quantized GGUF exports for the fastest local iteration path.",
          "Promote to the API preset once prompts and safety settings stabilize."
        ]
      },
      {
        id: "single-node-api",
        label: "Single-node API",
        runtime: "vLLM OpenAI-compatible server",
        recommended: !localRecommended,
        summary: "Expose a production-style chat and embeddings API on one GPU node with minimal operational glue.",
        useCase: "Back internal tools, staging apps, and evaluation jobs with an OpenAI-compatible endpoint.",
        infrastructure: tensorParallelSize > 1 ? "2x 40 GB GPUs or better" : "1x 24–48 GB GPU node",
        ports: ["8000/tcp"],
        env: [
          {
            key: "MODEL_PATH",
            value: weightRoot,
            description: "Mount verified weights and tokenizer artifacts into the container."
          },
          {
            key: "SERVED_MODEL_NAME",
            value: model.slug,
            description: "Stable model ID for downstream clients and benchmarks."
          },
          {
            key: "TENSOR_PARALLEL_SIZE",
            value: String(tensorParallelSize),
            description: "Increase for larger checkpoints or multi-GPU throughput."
          }
        ],
        commands: [
          `docker run --gpus all --rm -p 8000:8000 -v ${weightRoot}:${weightRoot} vllm/vllm-openai:latest --model ${weightRoot} --served-model-name ${model.slug} --max-model-len ${contextTokens} --tensor-parallel-size ${tensorParallelSize}`
        ],
        healthcheck: "curl http://127.0.0.1:8000/health",
        verifyCommand: `curl http://127.0.0.1:8000/v1/chat/completions -H 'Content-Type: application/json' -d '{"model":"${model.slug}","messages":[{"role":"user","content":"Reply with the word ready."}]}'`,
        notes: [
          "This preset is the easiest bridge from local evaluation to application integration.",
          "Keep weights on a mounted local path so deployment remains traceable and checksum-verifiable.",
          "Pair the endpoint with evaluation or governance skills for release operations."
        ]
      },
      {
        id: "compose-stack",
        label: "Team staging stack",
        runtime: "Docker Compose",
        summary: "Standardize a reproducible staging stack your team can boot and inspect from one manifest.",
        useCase: "Hand off a deployment recipe to app engineers or reviewers without rewriting runtime flags.",
        infrastructure: "1 shared GPU host with Docker Compose and a mounted artifact volume",
        ports: ["8000/tcp"],
        env: [
          {
            key: "MODEL_ROOT",
            value: weightRoot,
            description: "Host path containing the verified open release weights."
          },
          {
            key: "MAX_MODEL_LEN",
            value: String(contextTokens),
            description: "Published context window carried into the staging service."
          }
        ],
        commands: [
          `mkdir -p deployments/${model.slug}`,
          `docker compose -f deployments/${model.slug}/compose.yaml up -d`,
          `docker compose -f deployments/${model.slug}/compose.yaml logs -f model-api`
        ],
        healthcheck: "curl http://127.0.0.1:8000/health",
        verifyCommand: `curl http://127.0.0.1:8000/v1/models`,
        manifestLabel: "compose.yaml",
        manifest: `services:
  model-api:
    image: vllm/vllm-openai:latest
    command: >-
      --model ${weightRoot}
      --served-model-name ${model.slug}
      --max-model-len ${contextTokens}
      --tensor-parallel-size ${tensorParallelSize}
    volumes:
      - ${weightRoot}:${weightRoot}:ro
    ports:
      - "8000:8000"
    deploy:
      resources:
        reservations:
          devices:
            - capabilities: [gpu]
    healthcheck:
      test: ["CMD", "curl", "-f", "http://127.0.0.1:8000/health"]
      interval: 30s
      timeout: 5s
      retries: 5`,
        notes: [
          "Save the compose manifest below, then bring the service up with one command.",
          "This is the cleanest way to hand a verified release to another team inside the organization.",
          "Add observability sidecars later without changing the model runtime contract."
        ]
      }
    ]
  };
}

export async function getModelDeploymentBundle(slug: string): Promise<DeploymentBundle | null> {
  const model = await getPublishedModelBySlug(slug);

  if (!model) {
    return null;
  }

  const compatibleSkills = await listPublishedSkills({ supportedModelSlug: model.slug });

  return getModelDeploymentBundleForModel(model, compatibleSkills);
}

export async function getSkillDeploymentBundleForSkill(skill: Skill, relatedModels: Model[] = []): Promise<DeploymentBundle | null> {
  const skillPackage = await getPublishedSkillPackage(skill.slug);

  if (!skillPackage) {
    return null;
  }

  const installCommand = extractInstallCommand(skill.quickstart[1]);
  const primaryExample = skill.examples[0]?.command ?? skill.quickstart[skill.quickstart.length - 1];
  const firstSupportedModel = skill.supportedModels[0] ?? "local-model";
  const replacements = {
    [firstSupportedModel]: "$MODEL_TARGET",
    "atlas-7b-instruct": "$MODEL_TARGET",
    "polaris-code-15b": "$MODEL_TARGET",
    "orion-vlm-9b": "$MODEL_TARGET"
  };
  const templatedPrimaryCommand = templateSkillCommand(primaryExample, replacements);
  const env: DeploymentEnvVar[] = [
    {
      key: "MODEL_TARGET",
      value: firstSupportedModel,
      description: "Catalog slug for local runs or an OpenAI-compatible endpoint for remote execution."
    },
    {
      key: "INPUT_PATH",
      value: `./inputs/${skill.slug}.json`,
      description: "Manifest, fixture, or suite path consumed by the skill."
    },
    {
      key: "OUTPUT_DIR",
      value: `./runs/${skill.slug}`,
      description: "Stable output directory for logs, traces, or audit bundles."
    }
  ];

  const ciManifest = `name: run-${skill.slug}
on:
  workflow_dispatch:
  pull_request:
jobs:
  ${skill.slug.replaceAll("-", "_")}:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: ${installCommand}
      - run: ${templatedPrimaryCommand}`;

  const workerManifest = `*/30 * * * * cd /srv/skills/${skill.slug} && ${templatedPrimaryCommand} >> /var/log/${skill.slug}.log 2>&1`;

  return {
    kind: "skill",
    slug: skill.slug,
    title: skill.name,
    summary:
      "Ship the skill as an executable workflow: validate it locally, run it on a schedule, or wire it directly into CI before release promotion.",
    apiPath: `/api/skills/${skill.slug}/deploy`,
    studioHref: `/deploy?model=${skill.supportedModels[0] ?? ""}&skill=${skill.slug}`,
    relatedLinks: skill.supportedModels.slice(0, 3).map((modelSlug) => {
      const linkedModel = relatedModels.find((model) => model.slug === modelSlug);

      return linkedModel
        ? {
            label: linkedModel.name,
            href: `/models/${linkedModel.slug}`,
            description: `Recommended target model for ${skill.name}.`
          }
        : {
            label: modelSlug,
            href: "/models",
            description: "Compatible target model from the public catalog."
          };
    }),
    presets: [
      {
        id: "local-run",
        label: "Local operator run",
        runtime: skill.runtimes.join(" + "),
        recommended: true,
        summary: "Fastest path to install the skill, execute one real job, and inspect the generated outputs.",
        useCase: "First-run validation for reviewers, operators, and contributors working on a single machine.",
        infrastructure: "Local checkout with the toolchain already implied by the published quickstart.",
        ports: [],
        env,
        commands: Array.from(new Set([...skill.quickstart, primaryExample])),
        healthcheck: `test -d ${env[2].value} || echo 'Inspect the generated output path after the first run.'`,
        verifyCommand: primaryExample,
        notes: [
          `Package entrypoint: ${skillPackage.entrypoint}`,
          "Use the example run as the baseline smoke test before promoting the skill into automation.",
          "Keep the output bundle so other maintainers can diff behavior across updates."
        ]
      },
      {
        id: "scheduled-worker",
        label: "Scheduled worker",
        runtime: "Cron or queue worker",
        summary: "Turn the skill into a repeatable background job against a stable model or manifest input.",
        useCase: "Benchmark refreshes, release audits, and recurring governance checks.",
        infrastructure: "One worker node with local checkout, durable logs, and a stable runtime environment.",
        ports: [],
        env,
        commands: [
          skill.quickstart[0],
          `cd ${skill.slug} && ${installCommand}`,
          `mkdir -p runs/${skill.slug}`,
          templatedPrimaryCommand
        ],
        healthcheck: `tail -n 20 /var/log/${skill.slug}.log`,
        verifyCommand: templatedPrimaryCommand,
        manifestLabel: "crontab entry",
        manifest: workerManifest,
        notes: [
          "Template the input path and model target before scheduling the first recurring run.",
          "Persist logs and outputs so reviewers can trace what changed between executions.",
          "Best for teams that want automation without forcing every workflow into an HTTP service."
        ]
      },
      {
        id: "ci-gate",
        label: "CI gate",
        runtime: "GitHub Actions or any CI runner",
        summary: "Promote the skill into release gating so openness checks or eval jobs run before merge or publish.",
        useCase: "Pull requests, release candidates, regression checks, and policy fixture validation.",
        infrastructure: "Ephemeral CI runner with the skill repo checked out and sample inputs committed.",
        ports: [],
        env,
        commands: [
          installCommand,
          templatedPrimaryCommand
        ],
        healthcheck: "Inspect the job logs and fail the pipeline on non-zero exit codes.",
        verifyCommand: templatedPrimaryCommand,
        manifestLabel: "workflow.yaml",
        manifest: ciManifest,
        notes: [
          "This path turns a public skill into a reusable quality gate across many repos.",
          "Prefer committed fixtures and manifests so CI remains reproducible.",
          "Pair with the manifest API if you want machine-readable compatibility checks."
        ]
      }
    ]
  };
}

export async function getSkillDeploymentBundle(slug: string): Promise<DeploymentBundle | null> {
  const skill = await getPublishedSkillBySlug(slug);

  if (!skill) {
    return null;
  }

  const relatedModels = await listPublishedModels({ slugs: skill.supportedModels });

  return getSkillDeploymentBundleForSkill(skill, relatedModels);
}

function getPresetById(bundle: DeploymentBundle, presetId?: string | null) {
  return bundle.presets.find((preset) => preset.id === presetId) ?? bundle.presets.find((preset) => preset.recommended) ?? bundle.presets[0];
}

function inferModelEndpointBase(presetId: string) {
  return presetId === "workstation" ? "http://127.0.0.1:11434" : "http://127.0.0.1:8000/v1";
}

function inferManifestPath(basePath: string, presetId: string, label?: string) {
  const normalizedLabel = (label || "manifest").toLowerCase();

  if (normalizedLabel.includes("modelfile")) {
    return `${basePath}/Modelfile`;
  }

  if (normalizedLabel.includes("compose")) {
    return `${basePath}/compose.yaml`;
  }

  if (normalizedLabel.includes("workflow")) {
    return `${basePath}/workflow.yaml`;
  }

  if (normalizedLabel.includes("crontab")) {
    return `${basePath}/${presetId}.cron`;
  }

  return `${basePath}/${presetId}.txt`;
}

function fillStackPlaceholders(command: string, values: Record<string, string>) {
  let nextCommand = command;

  for (const [key, value] of Object.entries(values)) {
    nextCommand = nextCommand.replaceAll(key, value);
  }

  return nextCommand;
}

function shellSingleQuote(value: string) {
  return `'${value.replaceAll("'", `'"'"'`)}'`;
}

function buildShellScript(commands: string[]) {
  return `#!/usr/bin/env bash\nset -euo pipefail\n\n${commands.join("\n\n")}`;
}

function buildPreflightScript(checks: DeploymentPreflightCheck[]) {
  const steps = checks
    .map((check) => {
      const severity = shellSingleQuote(check.severity.toUpperCase());
      const label = shellSingleQuote(check.label);
      const expectation = shellSingleQuote(check.expectation);
      const failureLabel = shellSingleQuote(check.severity === "required" ? "FAIL" : "WARN");
      const failureAction = check.severity === "required" ? "exit_code=1" : ":";

      return `printf "\\n[%s] %s\\n" ${severity} ${label}\nif ${check.command}; then\n  printf "PASS: %s\\n" ${expectation}\nelse\n  printf "%s: %s\\n" ${failureLabel} ${expectation} >&2\n  ${failureAction}\nfi`;
    })
    .join("\n\n");

  return `#!/usr/bin/env bash\nset -u -o pipefail\n\nexit_code=0\n\nprintf "Running deployment preflight...\\n"\n\n${steps}\n\nexit "$exit_code"`;
}

function buildSingleNodeComposeManifest(model: Model) {
  const weightRoot = getModelWeightRoot(model.slug);
  const contextTokens = parseContextWindowTokens(model.contextWindow);
  const tensorParallelSize = parseParamsBillions(model.params) >= 13 ? 2 : 1;

  return `services:\n  model-api:\n    image: vllm/vllm-openai:latest\n    command: >-\n      --model ${weightRoot}\n      --served-model-name ${model.slug}\n      --max-model-len ${contextTokens}\n      --tensor-parallel-size ${tensorParallelSize}\n    volumes:\n      - ${weightRoot}:${weightRoot}:ro\n    ports:\n      - "8000:8000"\n    deploy:\n      resources:\n        reservations:\n          devices:\n            - capabilities: [gpu]\n    healthcheck:\n      test: ["CMD", "curl", "-f", "http://127.0.0.1:8000/health"]\n      interval: 30s\n      timeout: 5s\n      retries: 5`;
}

function buildMakefile(input: {
  envPath: string;
  preflightPath: string;
  bootstrapPath: string;
  smokeTestPath: string;
  healthchecks: string[];
  verifyCommands: string[];
  composePath?: string;
}) {
  const phonyTargets = [
    "preflight",
    "bootstrap",
    "up",
    ...(input.composePath ? ["up-compose"] : []),
    "health",
    "verify",
    "smoke",
    "print-env"
  ];
  const lines = [
    "SHELL := /usr/bin/env bash",
    "",
    `.PHONY: ${phonyTargets.join(" ")}`,
    "",
    `ENV_FILE := ${input.envPath}`,
    `PREFLIGHT := ${input.preflightPath}`,
    `BOOTSTRAP := ${input.bootstrapPath}`,
    `SMOKE := ${input.smokeTestPath}`,
    ...(input.composePath ? [`COMPOSE_FILE := ${input.composePath}`] : []),
    "",
    "preflight:",
    "\tbash $(PREFLIGHT)",
    "",
    "bootstrap: preflight",
    "\tbash $(BOOTSTRAP)",
    "",
    "up: bootstrap",
    ...(input.composePath
      ? [
          "",
          "up-compose: preflight",
          "\tdocker compose -f $(COMPOSE_FILE) up -d"
        ]
      : []),
    "",
    "health:",
    ...input.healthchecks.map((command) => `\t${command}`),
    "",
    "verify:",
    ...input.verifyCommands.map((command) => `\t${command}`),
    "",
    "smoke:",
    "\tbash $(SMOKE)",
    "",
    "print-env:",
    "\tcat $(ENV_FILE)"
  ];

  return lines.join("\n");
}

function buildStarterManifests(input: {
  manifestBasePath: string;
  env: DeploymentEnvVar[];
  commands: string[];
  preflightChecks: DeploymentPreflightCheck[];
  healthchecks: string[];
  verifyCommands: string[];
  model: Model;
  modelPresetId: string;
}) {
  const envPath = `${input.manifestBasePath}/.env.example`;
  const preflightPath = `${input.manifestBasePath}/preflight.sh`;
  const smokeTestPath = `${input.manifestBasePath}/smoke-test.sh`;
  const bootstrapPath = `${input.manifestBasePath}/bootstrap.sh`;
  const makefilePath = `${input.manifestBasePath}/Makefile`;
  const manifests: DeploymentManifestFile[] = [
    {
      label: ".env.example",
      path: envPath,
      content: input.env.map((envVar) => `${envVar.key}=${envVar.value}`).join("\n")
    },
    {
      label: "preflight.sh",
      path: preflightPath,
      content: buildPreflightScript(input.preflightChecks)
    },
    {
      label: "smoke-test.sh",
      path: smokeTestPath,
      content: buildShellScript([...input.healthchecks, ...input.verifyCommands])
    },
    {
      label: "bootstrap.sh",
      path: bootstrapPath,
      content: buildShellScript(input.commands)
    }
  ];

  let composePath: string | undefined;

  if (input.modelPresetId === "single-node-api") {
    composePath = `${input.manifestBasePath}/compose.generated.yaml`;
    manifests.push({
      label: "compose.generated.yaml",
      path: composePath,
      content: buildSingleNodeComposeManifest(input.model)
    });
  }

  if (input.modelPresetId === "compose-stack") {
    composePath = `${input.manifestBasePath}/compose.yaml`;
  }

  manifests.push({
    label: "Makefile",
    path: makefilePath,
    content: buildMakefile({
      envPath,
      preflightPath,
      bootstrapPath,
      smokeTestPath,
      healthchecks: input.healthchecks,
      verifyCommands: input.verifyCommands,
      composePath
    })
  });

  return manifests;
}

function getManifestBaseName(manifestBasePath: string) {
  const segments = manifestBasePath.split("/").filter(Boolean);
  return segments[segments.length - 1] ?? "stack";
}

function buildSystemdService(input: {
  description: string;
  composeFilename: string;
}) {
  return [
    "[Unit]",
    `Description=${input.description}`,
    "After=network-online.target docker.service",
    "Requires=docker.service",
    "",
    "[Service]",
    "Type=simple",
    "WorkingDirectory=REPLACE_WITH_STACK_PATH",
    `ExecStart=/usr/bin/env bash -lc ${shellSingleQuote(`docker compose -f ${input.composeFilename} up`)}`,
    `ExecStop=/usr/bin/env bash -lc ${shellSingleQuote(`docker compose -f ${input.composeFilename} down`)}`,
    "Restart=always",
    "RestartSec=5",
    "",
    "[Install]",
    "WantedBy=multi-user.target"
  ].join("\n");
}

function buildSystemdInstallScript(input: {
  stackName: string;
  serviceFilename: string;
}) {
  return [
    "#!/usr/bin/env bash",
    "set -euo pipefail",
    "",
    `STACK_PATH="\${STACK_PATH:-/srv/open-model-hub/${input.stackName}}"`,
    `SCRIPT_DIR="$(cd "$(dirname "\${BASH_SOURCE[0]}")" && pwd)"`,
    `UNIT_PATH="/etc/systemd/system/${input.serviceFilename}"`,
    "",
    `sed "s|REPLACE_WITH_STACK_PATH|\${STACK_PATH}|g" "\${SCRIPT_DIR}/${input.serviceFilename}" | sudo tee "\${UNIT_PATH}" >/dev/null`,
    "sudo systemctl daemon-reload",
    `sudo systemctl enable --now ${input.serviceFilename}`,
    `printf "Installed %s at %s\n" ${shellSingleQuote(input.serviceFilename)} "\${UNIT_PATH}"`
  ].join("\n");
}

function buildSshDeployScript(input: {
  stackName: string;
  composeFilename?: string;
}) {
  const launchCommand = input.composeFilename
    ? `docker compose -f ${input.composeFilename} up -d`
    : "bash bootstrap.sh";

  return [
    "#!/usr/bin/env bash",
    "set -euo pipefail",
    "",
    `: "\${REMOTE_HOST:?Set REMOTE_HOST to the destination machine}"`,
    `REMOTE_USER="\${REMOTE_USER:-$USER}"`,
    `REMOTE_PATH="\${REMOTE_PATH:-/srv/open-model-hub/${input.stackName}}"`,
    `RUN_SMOKE="\${RUN_SMOKE:-1}"`,
    `SCRIPT_DIR="$(cd "$(dirname "\${BASH_SOURCE[0]}")" && pwd)"`,
    `STACK_DIR="$(cd "\${SCRIPT_DIR}/../.." && pwd)"`,
    "",
    `rsync -az --delete "\${STACK_DIR}/" "\${REMOTE_USER}@\${REMOTE_HOST}:\${REMOTE_PATH}/"`,
    `ssh "\${REMOTE_USER}@\${REMOTE_HOST}" "cd \${REMOTE_PATH} && bash preflight.sh && ${launchCommand} && if [ \"\${RUN_SMOKE}\" = \"1\" ]; then bash smoke-test.sh; fi"`
  ].join("\n");
}

function buildTargetAdapters(input: {
  manifestBasePath: string;
  model: Model;
  modelPresetId: string;
  skill?: { slug: string; name: string } | null;
}) {
  const stackName = getManifestBaseName(input.manifestBasePath);
  const envPath = `${input.manifestBasePath}/.env.example`;
  const preflightPath = `${input.manifestBasePath}/preflight.sh`;
  const bootstrapPath = `${input.manifestBasePath}/bootstrap.sh`;
  const smokeTestPath = `${input.manifestBasePath}/smoke-test.sh`;
  const makefilePath = `${input.manifestBasePath}/Makefile`;
  const composePath =
    input.modelPresetId === "single-node-api"
      ? `${input.manifestBasePath}/compose.generated.yaml`
      : input.modelPresetId === "compose-stack"
        ? `${input.manifestBasePath}/compose.yaml`
        : null;
  const targetCommand = composePath ? "up-compose" : "up";
  const adapters: DeploymentTargetAdapter[] = [
    {
      id: "shell-local",
      label: "Shell quickstart",
      summary: "Run the stack from the extracted bundle with preflight, launch, and smoke checks in one operator path.",
      recommended: !composePath,
      launchCommand: `make -f ${makefilePath} preflight && make -f ${makefilePath} ${targetCommand} && make -f ${makefilePath} smoke`,
      manifests: [envPath, preflightPath, bootstrapPath, smokeTestPath, makefilePath, ...(composePath ? [composePath] : [])],
      notes: [
        "Best for local bring-up, SSH sessions, and fast operator debugging.",
        "Keeps all runtime details in the bundle so another maintainer can replay the exact same path."
      ]
    }
  ];
  const manifests: DeploymentManifestFile[] = [];

  if (composePath) {
    const composeFilename = composePath.split("/").pop() ?? "compose.yaml";
    const systemdDir = `${input.manifestBasePath}/targets/systemd`;
    const serviceFilename = `open-model-${stackName}.service`;
    const servicePath = `${systemdDir}/${serviceFilename}`;
    const installPath = `${systemdDir}/install-systemd.sh`;

    manifests.push(
      {
        label: serviceFilename,
        path: servicePath,
        content: buildSystemdService({
          description: `${input.model.name} open model API (${stackName})`,
          composeFilename
        })
      },
      {
        label: "install-systemd.sh",
        path: installPath,
        content: buildSystemdInstallScript({
          stackName,
          serviceFilename
        })
      }
    );

    adapters.push(
      {
        id: "docker-compose",
        label: "Docker Compose handoff",
        summary: "Move the verified stack onto a shared GPU box with the generated compose manifest and smoke checks.",
        recommended: true,
        launchCommand: `bash ${preflightPath} && docker compose -f ${composePath} up -d && bash ${smokeTestPath}`,
        manifests: [composePath, preflightPath, smokeTestPath, makefilePath],
        notes: [
          "Best for team staging, shared QA boxes, and internal application integration.",
          "Pair with the SSH adapter when the operator and GPU host are not the same machine."
        ]
      },
      {
        id: "systemd-service",
        label: "Systemd service",
        summary: "Install the compose-backed model API as a restartable Linux service on a persistent GPU machine.",
        launchCommand: `bash ${installPath}`,
        manifests: [servicePath, installPath],
        notes: [
          "Set STACK_PATH before running the installer if the bundle will live somewhere other than /srv/open-model-hub.",
          input.skill
            ? `This service keeps the ${input.model.name} runtime online; run ${input.skill.name} separately with the bundled commands or CI workflow.`
            : "Use this when you want service restarts, boot-time recovery, and operator-friendly handoff on Linux."
        ]
      }
    );
  }

  const sshDir = `${input.manifestBasePath}/targets/ssh`;
  const sshEnvPath = `${sshDir}/.env.remote.example`;
  const sshScriptPath = `${sshDir}/deploy.remote.sh`;

  manifests.push(
    {
      label: ".env.remote.example",
      path: sshEnvPath,
      content: [`REMOTE_HOST=gpu-box.example.org`, `REMOTE_USER=ubuntu`, `REMOTE_PATH=/srv/open-model-hub/${stackName}`, `RUN_SMOKE=1`].join("\n")
    },
    {
      label: "deploy.remote.sh",
      path: sshScriptPath,
      content: buildSshDeployScript({
        stackName,
        composeFilename: composePath?.split("/").pop()
      })
    }
  );

  adapters.push({
    id: "ssh-handoff",
    label: "SSH handoff",
    summary: "Sync the generated stack directory to a remote machine and execute preflight plus launch commands over SSH.",
    launchCommand: `bash ${sshScriptPath}`,
    manifests: [sshEnvPath, sshScriptPath, preflightPath, ...(composePath ? [composePath] : [bootstrapPath]), smokeTestPath],
    notes: [
      "Best for handing the bundle to a dedicated GPU host without manually recreating paths and commands.",
      "The remote host still needs the published weights mounted at the expected location because preflight checks that directly."
    ]
  });

  return {
    adapters,
    manifests
  };
}


function dedupePreflightChecks(checks: DeploymentPreflightCheck[]) {
  const seen = new Set<string>();

  return checks.filter((check) => {
    if (seen.has(check.id)) {
      return false;
    }

    seen.add(check.id);
    return true;
  });
}

function buildToolchainPreflightChecks(commands: string[]) {
  const joined = commands.join("\n");
  const checks: DeploymentPreflightCheck[] = [];

  if (/\bpython(?:3)?\b|\bpip(?:3)?\b/.test(joined)) {
    checks.push({
      id: "python-runtime",
      label: "Python runtime",
      command: "command -v python >/dev/null 2>&1 || command -v python3 >/dev/null 2>&1",
      expectation: "Python is available for the selected deployment commands.",
      severity: "required"
    });
  }

  if (/\bnode\b|\bnpm\b|\bnpx\b|\bpnpm\b|\byarn\b/.test(joined)) {
    checks.push({
      id: "node-toolchain",
      label: "Node.js toolchain",
      command:
        "command -v node >/dev/null 2>&1 && (command -v npm >/dev/null 2>&1 || command -v pnpm >/dev/null 2>&1 || command -v yarn >/dev/null 2>&1)",
      expectation: "Node.js plus a package manager is available for the selected deployment commands.",
      severity: "required"
    });
  }

  return checks;
}

function buildPreflightChecks(input: {
  model: Model;
  modelPresetId: string;
  commands: string[];
  skillSlug?: string | null;
}) {
  const weightRoot = getModelWeightRoot(input.model.slug);
  const checks: DeploymentPreflightCheck[] = [
    {
      id: "curl",
      label: "Healthcheck tooling",
      command: "command -v curl >/dev/null 2>&1",
      expectation: "curl is installed for healthchecks and smoke tests.",
      severity: "required"
    },
    {
      id: "verified-weights",
      label: "Verified model artifacts",
      command: `test -d ${weightRoot}`,
      expectation: `Verified model artifacts are available at ${weightRoot}.`,
      severity: "required"
    }
  ];

  if (input.modelPresetId === "workstation") {
    checks.push(
      {
        id: "ollama-runtime",
        label: "Ollama runtime",
        command: "command -v ollama >/dev/null 2>&1",
        expectation: "Ollama is installed and available on PATH.",
        severity: "required"
      },
      {
        id: "gguf-artifact",
        label: "Quantized GGUF export",
        command: `test -f ${weightRoot}/${input.model.slug}.gguf`,
        expectation: `A GGUF export exists at ${weightRoot}/${input.model.slug}.gguf for the workstation preset.`,
        severity: "required"
      },
      {
        id: "workstation-port",
        label: "Workstation endpoint port",
        command: "! command -v lsof >/dev/null 2>&1 || ! lsof -iTCP:11434 -sTCP:LISTEN >/dev/null 2>&1",
        expectation: "Port 11434 is free before starting the local Ollama runtime.",
        severity: "recommended"
      }
    );
  }

  if (input.modelPresetId === "single-node-api" || input.modelPresetId === "compose-stack") {
    checks.push(
      {
        id: "docker-cli",
        label: "Docker CLI",
        command: "command -v docker >/dev/null 2>&1",
        expectation: "Docker CLI is installed for the selected API preset.",
        severity: "required"
      },
      {
        id: "docker-daemon",
        label: "Docker daemon",
        command: "docker info >/dev/null 2>&1",
        expectation: "Docker daemon is reachable by the current user.",
        severity: "required"
      },
      {
        id: "gpu-runtime",
        label: "GPU runtime",
        command: "command -v nvidia-smi >/dev/null 2>&1",
        expectation: "NVIDIA tooling is present for GPU-backed vLLM execution.",
        severity: "required"
      },
      {
        id: "api-port",
        label: "API port",
        command: "! command -v lsof >/dev/null 2>&1 || ! lsof -iTCP:8000 -sTCP:LISTEN >/dev/null 2>&1",
        expectation: "Port 8000 is free before starting the model API endpoint.",
        severity: "recommended"
      }
    );
  }

  if (input.skillSlug) {
    checks.push({
      id: `skill-input-${input.skillSlug}`,
      label: "Skill input fixture",
      command: `test -f ./inputs/${input.skillSlug}.json`,
      expectation: `An input manifest exists at ./inputs/${input.skillSlug}.json before the first skill run.`,
      severity: "recommended"
    });
  }

  return dedupePreflightChecks([...checks, ...buildToolchainPreflightChecks(input.commands)]);
}

export async function listCompatibleSkillsForModel(modelSlug: string) {
  return listPublishedSkills({ supportedModelSlug: modelSlug });
}


export async function getDeploymentStackBlueprintForModel(input: {
  model: Model;
  modelPresetId?: string | null;
  skill?: Skill | null;
  skillPresetId?: string | null;
}): Promise<DeploymentStackBlueprint | null> {
  const { model } = input;
  const modelBundle = getModelDeploymentBundleForModel(model);

  const modelPreset = getPresetById(modelBundle, input.modelPresetId);
  const endpointBase = inferModelEndpointBase(modelPreset.id);
  const manifestBasePath = input.skill
    ? `deployments/stacks/${model.slug}${input.skill ? `-${input.skill.slug}` : ""}`
    : `deployments/${model.slug}`;
  const manifests: DeploymentManifestFile[] = [];

  if (modelPreset.manifest) {
    manifests.push({
      label: modelPreset.manifestLabel || "Manifest",
      path: inferManifestPath(manifestBasePath, modelPreset.id, modelPreset.manifestLabel),
      content: modelPreset.manifest
    });
  }

  const modelResource: DeploymentStackResource = {
    slug: model.slug,
    title: model.name,
    href: `/models/${model.slug}`,
    presetId: modelPreset.id,
    presetLabel: modelPreset.label,
    runtime: modelPreset.runtime
  };
  const modelCommands = [...modelPreset.commands];
  const modelPreflightChecks = buildPreflightChecks({
    model,
    modelPresetId: modelPreset.id,
    commands: modelCommands
  });
  const modelHealthchecks = [modelPreset.healthcheck];
  const modelVerifyCommands = [modelPreset.verifyCommand];

  if (!input.skill) {
    manifests.push(
      ...buildStarterManifests({
        manifestBasePath,
        env: modelPreset.env,
        commands: modelCommands,
        preflightChecks: modelPreflightChecks,
        healthchecks: modelHealthchecks,
        verifyCommands: modelVerifyCommands,
        model,
        modelPresetId: modelPreset.id
      })
    );

    const targetAdapters = buildTargetAdapters({
      manifestBasePath,
      model,
      modelPresetId: modelPreset.id
    });

    manifests.push(...targetAdapters.manifests);

    return {
      title: `${model.name} deployment blueprint`,
      summary: `Deploy ${model.name} with the ${modelPreset.label.toLowerCase()} path and keep the runtime configuration reproducible for the next operator.`,
      apiPath: `/api/deployments/stack?model=${model.slug}&modelPreset=${modelPreset.id}`,
      endpointBase,
      model: modelResource,
      skill: null,
      env: modelPreset.env,
      commands: modelCommands,
      targetAdapters: targetAdapters.adapters,
      preflightChecks: modelPreflightChecks,
      healthchecks: modelHealthchecks,
      verifyCommands: modelVerifyCommands,
      manifests,
      notes: [
        ...modelPreset.notes,
        "Run the bundled preflight helper before first bootstrap so missing runtimes, weights, and ports fail fast.",
        "Use the bundled Makefile to print env defaults, bootstrap the runtime, and run the smoke test from one entrypoint.",
        "Use a target adapter when you need to hand the same bundle to a GPU host, shared staging box, or long-running Linux service."
      ]
    };
  }

  const skill = input.skill;
  const skillBundle = skill ? await getSkillDeploymentBundleForSkill(skill) : null;

  if (!skill || !skillBundle || !skill.supportedModels.includes(model.slug)) {
    return null;
  }

  const skillPreset = getPresetById(skillBundle, input.skillPresetId);
  const stackValues = {
    "$MODEL_TARGET": model.slug,
    "$MODEL_API_BASE": endpointBase,
    "$INPUT_PATH": `./inputs/${skill.slug}.json`,
    "$OUTPUT_DIR": `./runs/${skill.slug}`
  };
  const skillCommands = skillPreset.commands.map((command) => fillStackPlaceholders(command, stackValues));
  const skillVerifyCommand = fillStackPlaceholders(skillPreset.verifyCommand, stackValues);
  const skillHealthcheck = fillStackPlaceholders(skillPreset.healthcheck, stackValues);
  const skillResource: DeploymentStackResource = {
    slug: skill.slug,
    title: skill.name,
    href: `/skills/${skill.slug}`,
    presetId: skillPreset.id,
    presetLabel: skillPreset.label,
    runtime: skillPreset.runtime
  };
  const stackEnv = [
    ...modelPreset.env,
    {
      key: "MODEL_TARGET",
      value: model.slug,
      description: "Model slug used by the skill when it targets a local or registered runtime."
    },
    {
      key: "MODEL_API_BASE",
      value: endpointBase,
      description: "HTTP base URL for adapters that call the served model over an API surface."
    },
    {
      key: "INPUT_PATH",
      value: `./inputs/${skill.slug}.json`,
      description: "Path to the suite, manifest, or fixture consumed by the skill."
    },
    {
      key: "OUTPUT_DIR",
      value: `./runs/${skill.slug}`,
      description: "Stable output path for traces, reports, or governance artifacts."
    }
  ];
  const commands = [...modelPreset.commands, `mkdir -p inputs runs/${skill.slug}`, ...skillCommands];
  const preflightChecks = buildPreflightChecks({
    model,
    modelPresetId: modelPreset.id,
    commands,
    skillSlug: skill.slug
  });
  const healthchecks = [modelPreset.healthcheck, skillHealthcheck];
  const verifyCommands = [modelPreset.verifyCommand, skillVerifyCommand];

  manifests.push(
    ...buildStarterManifests({
      manifestBasePath,
      env: stackEnv,
      commands,
      preflightChecks,
      healthchecks,
      verifyCommands,
      model,
      modelPresetId: modelPreset.id
    })
  );

  if (skillPreset.manifest) {
    manifests.push({
      label: skillPreset.manifestLabel || "Skill manifest",
      path: inferManifestPath(manifestBasePath, skillPreset.id, skillPreset.manifestLabel),
      content: skillPreset.manifest
    });
  }

  const targetAdapters = buildTargetAdapters({
    manifestBasePath,
    model,
    modelPresetId: modelPreset.id,
    skill: {
      slug: skill.slug,
      name: skill.name
    }
  });

  manifests.push(...targetAdapters.manifests);

  return {
    title: `${model.name} + ${skill.name} stack blueprint`,
    summary: `Deploy ${model.name} and wire ${skill.name} into the same operating path so teams can move from runtime bring-up to repeatable evaluation or governance work in one handoff.`,
    apiPath: `/api/deployments/stack?model=${model.slug}&modelPreset=${modelPreset.id}&skill=${skill.slug}&skillPreset=${skillPreset.id}`,
    endpointBase,
    model: modelResource,
    skill: skillResource,
    env: stackEnv,
    commands,
    targetAdapters: targetAdapters.adapters,
    preflightChecks,
    healthchecks,
    verifyCommands,
    manifests,
    notes: [
      ...modelPreset.notes,
      ...skillPreset.notes,
      "Run the bundled preflight helper before first bootstrap so missing runtimes, weights, or skill inputs fail before the long path begins.",
      "Use the bundled Makefile to bootstrap the runtime, switch to Docker Compose when available, and rerun smoke checks without rebuilding the stack by hand.",
      "Use a target adapter when this stack needs to move from a local handoff into SSH-driven deployment or a long-running Linux service.",
      `Compatibility path: ${skill.name} declares support for ${model.name}.`
    ]
  };
}

export async function getDeploymentStackBlueprint(input: {
  modelSlug: string;
  modelPresetId?: string | null;
  skillSlug?: string | null;
  skillPresetId?: string | null;
}): Promise<DeploymentStackBlueprint | null> {
  const model = await getPublishedModelBySlug(input.modelSlug);

  if (!model) {
    return null;
  }

  const skill = input.skillSlug ? await getPublishedSkillBySlug(input.skillSlug) : null;

  return await getDeploymentStackBlueprintForModel({
    model,
    modelPresetId: input.modelPresetId,
    skill,
    skillPresetId: input.skillPresetId
  });
}
