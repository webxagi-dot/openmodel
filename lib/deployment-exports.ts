import { buildTarArchive, TarArchiveEntry } from "@/lib/archive";
import { DeploymentManifestFile, DeploymentStackBlueprint } from "@/lib/deployments";

function hasComposeTarget(blueprint: DeploymentStackBlueprint) {
  return blueprint.manifests.some(
    (manifest) => manifest.path.endsWith("/compose.generated.yaml") || manifest.path.endsWith("/compose.yaml")
  );
}

function getMakefilePath(blueprint: DeploymentStackBlueprint) {
  return blueprint.manifests.find((manifest) => manifest.path.endsWith("/Makefile"))?.path ?? null;
}

function isExecutableManifest(manifest: DeploymentManifestFile) {
  return manifest.path.endsWith(".sh");
}

export function getDeploymentStackFileStem(blueprint: DeploymentStackBlueprint) {
  return blueprint.skill
    ? `${blueprint.model.slug}-${blueprint.skill.slug}-stack`
    : `${blueprint.model.slug}-deployment`;
}

export function getDeploymentStackQuickstartCommands(blueprint: DeploymentStackBlueprint) {
  const fileStem = getDeploymentStackFileStem(blueprint);
  const makefilePath = getMakefilePath(blueprint);
  const commands = [`tar -xf ${fileStem}.tar`, `cd ${fileStem}`];

  if (!makefilePath) {
    return [...commands, ...blueprint.commands];
  }

  const makePrefix = `make -f ${makefilePath}`;

  return [
    ...commands,
    `${makePrefix} print-env`,
    `${makePrefix} preflight`,
    hasComposeTarget(blueprint) ? `${makePrefix} up-compose` : `${makePrefix} up`,
    `${makePrefix} smoke`
  ];
}

export function renderDeploymentStackMarkdown(blueprint: DeploymentStackBlueprint) {
  const quickstartCommands = getDeploymentStackQuickstartCommands(blueprint);
  const sections = [
    `# ${blueprint.title}`,
    "",
    blueprint.summary,
    "",
    `- Model: ${blueprint.model.title} (${blueprint.model.presetLabel})`,
    blueprint.skill ? `- Skill: ${blueprint.skill.title} (${blueprint.skill.presetLabel})` : "- Skill: none attached",
    `- Endpoint base: ${blueprint.endpointBase}`,
    "",
    "## Target adapters",
    "",
    ...blueprint.targetAdapters.flatMap((adapter) => [
      `### ${adapter.label}`,
      "",
      adapter.summary,
      "",
      `- Launch: \`${adapter.launchCommand}\``,
      `- Files: ${adapter.manifests.map((path) => `\`${path}\``).join(", ")}`,
      ...adapter.notes.map((note) => `- ${note}`),
      ""
    ]),
    "## Bundle quickstart",
    "",
    ...quickstartCommands.map((command, index) => `${index + 1}. \`${command}\``),
    "",
    "## Preflight",
    "",
    ...blueprint.preflightChecks.map(
      (check) => `- [${check.severity}] ${check.label}: \`${check.command}\` — ${check.expectation}`
    ),
    "",
    "## Environment",
    "",
    ...blueprint.env.map((envVar) => `- \`${envVar.key}\` = \`${envVar.value}\` — ${envVar.description}`),
    "",
    "## Launch sequence",
    "",
    ...blueprint.commands.map((command, index) => `${index + 1}. \`${command}\``),
    "",
    "## Healthchecks",
    "",
    ...blueprint.healthchecks.map((healthcheck) => `- \`${healthcheck}\``),
    "",
    "## Verification",
    "",
    ...blueprint.verifyCommands.map((command) => `- \`${command}\``),
    "",
    "## Generated files",
    "",
    ...blueprint.manifests.map((manifest) => `- \`${manifest.path}\` (${manifest.label})`),
    "",
    "## Operator notes",
    "",
    ...blueprint.notes.map((note) => `- ${note}`)
  ];

  return sections.join("\n");
}

export function buildDeploymentStackArchive(blueprint: DeploymentStackBlueprint) {
  const fileStem = getDeploymentStackFileStem(blueprint);
  const root = fileStem;
  const entries: TarArchiveEntry[] = [
    {
      path: `${root}/README.md`,
      content: renderDeploymentStackMarkdown(blueprint)
    },
    {
      path: `${root}/stack.json`,
      content: JSON.stringify(blueprint, null, 2)
    },
    ...blueprint.manifests.map((manifest) => ({
      path: `${root}/${manifest.path.replace(/^\.?\/?/, "")}`,
      content: manifest.content,
      mode: isExecutableManifest(manifest) ? 0o755 : 0o644
    }))
  ];

  return buildTarArchive(entries);
}
