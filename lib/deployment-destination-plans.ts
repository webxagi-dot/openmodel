import type { DeploymentDestinationRecord } from "@/lib/deployment-destinations";
import { getDeploymentDestinationKindLabel } from "@/lib/deployment-destinations";
import type { DeploymentStackBlueprint } from "@/lib/deployments";

export type DeploymentDestinationLaunchPlan = {
  destination: {
    id: string;
    name: string;
    kind: string;
    host: string;
    sshPort: number;
    remoteUser?: string | null;
    remotePath: string;
    environment?: string | null;
    region?: string | null;
    gpuClass?: string | null;
  };
  adapterLabel: string;
  summary: string;
  command: string;
  notes: string[];
};

function findManifestPath(blueprint: DeploymentStackBlueprint, suffix: string) {
  return blueprint.manifests.find((manifest) => manifest.path.endsWith(suffix))?.path ?? null;
}

export function buildDeploymentDestinationLaunchPlan(
  blueprint: DeploymentStackBlueprint,
  destination: DeploymentDestinationRecord
): DeploymentDestinationLaunchPlan | null {
  const sshScriptPath = findManifestPath(blueprint, "/targets/ssh/deploy.remote.sh");

  if (!sshScriptPath) {
    return null;
  }

  const remoteUser = destination.remoteUser || "ubuntu";
  const sshPrefix = `REMOTE_HOST=${destination.host} REMOTE_USER=${remoteUser} REMOTE_PORT=${destination.sshPort} REMOTE_PATH=${destination.remotePath}`;
  const baseNotes = [
    `${destination.name} uses the ${getDeploymentDestinationKindLabel(destination.kind).toLowerCase()} profile.`,
    destination.environment ? `Environment: ${destination.environment}.` : null,
    destination.region ? `Region: ${destination.region}.` : null,
    destination.gpuClass ? `GPU class: ${destination.gpuClass}.` : null
  ].filter(Boolean) as string[];

  if (destination.kind === "systemd") {
    return {
      destination: {
        id: destination.id,
        name: destination.name,
        kind: destination.kind,
        host: destination.host,
        sshPort: destination.sshPort,
        remoteUser: destination.remoteUser,
        remotePath: destination.remotePath,
        environment: destination.environment,
        region: destination.region,
        gpuClass: destination.gpuClass
      },
      adapterLabel: "Systemd service",
      summary: "Ship the stack to the saved host, then install the generated Linux service so the model runtime stays up across reboots.",
      command: `${sshPrefix} bash ${sshScriptPath} && ssh -p ${destination.sshPort} ${remoteUser}@${destination.host} \"cd ${destination.remotePath} && STACK_PATH=${destination.remotePath} bash targets/systemd/install-systemd.sh\"`,
      notes: [
        ...baseNotes,
        "This path first performs the SSH handoff, then installs the generated systemd unit on the remote machine.",
        "Run this from the extracted deployment bundle so all generated helper paths stay valid."
      ]
    };
  }

  return {
    destination: {
      id: destination.id,
      name: destination.name,
      kind: destination.kind,
      host: destination.host,
      sshPort: destination.sshPort,
      remoteUser: destination.remoteUser,
      remotePath: destination.remotePath,
      environment: destination.environment,
      region: destination.region,
      gpuClass: destination.gpuClass
    },
    adapterLabel: destination.kind === "docker_compose" ? "Docker Compose handoff" : "SSH handoff",
    summary:
      destination.kind === "docker_compose"
        ? "Push the generated stack to the saved host and launch the compose-backed runtime remotely with preflight and smoke checks."
        : "Push the generated stack to the saved host and run the remote preflight plus launch path over SSH.",
    command: `${sshPrefix} bash ${sshScriptPath}`,
    notes: [
      ...baseNotes,
      "The remote machine still needs the verified weights mounted at the expected model path.",
      "Run this from the extracted deployment bundle so the generated SSH handoff script can locate the full stack directory."
    ]
  };
}
