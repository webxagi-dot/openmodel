export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") {
    return;
  }

  const { assertRuntimeEnvReady } = await import("./lib/runtime-env");
  assertRuntimeEnvReady();
}
