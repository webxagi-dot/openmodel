import { readFileSync, statSync } from "node:fs"
import { registerHooks } from "node:module"
import os from "node:os"
import path from "node:path"
import process from "node:process"
import { pathToFileURL } from "node:url"

import ts from "typescript"

const rootDir = process.cwd()

function isFile(candidate) {
  try {
    return statSync(candidate).isFile()
  } catch {
    return false
  }
}

function tryResolve(basePath) {
  const candidates = [
    `${basePath}.ts`,
    `${basePath}.tsx`,
    `${basePath}.js`,
    `${basePath}.mjs`,
    path.join(basePath, "index.ts"),
    path.join(basePath, "index.tsx"),
    path.join(basePath, "index.js"),
    path.join(basePath, "index.mjs")
  ]

  for (const candidate of candidates) {
    if (isFile(candidate)) {
      return candidate
    }
  }

  return null
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") {
      return {
        url: pathToFileURL(path.join(rootDir, "node_modules/next/dist/compiled/server-only/empty.js")).href,
        shortCircuit: true
      }
    }

    if (specifier.startsWith("@/")) {
      const resolved = tryResolve(path.join(rootDir, specifier.slice(2)))

      if (!resolved) {
        throw new Error(`Unable to resolve alias: ${specifier}`)
      }

      return {
        url: pathToFileURL(resolved).href,
        shortCircuit: true
      }
    }

    if (specifier.startsWith("next/")) {
      const resolved = tryResolve(path.join(rootDir, "node_modules", specifier))

      if (resolved) {
        return {
          url: pathToFileURL(resolved).href,
          shortCircuit: true
        }
      }
    }

    return nextResolve(specifier, context)
  },
  load(url, context, nextLoad) {
    if (url.startsWith("file:") && (url.endsWith(".ts") || url.endsWith(".tsx"))) {
      const filename = new URL(url)
      const source = readFileSync(filename, "utf8")
      const transpiled = ts.transpileModule(source, {
        compilerOptions: {
          module: ts.ModuleKind.ESNext,
          target: ts.ScriptTarget.ES2022,
          moduleResolution: ts.ModuleResolutionKind.Bundler,
          esModuleInterop: true,
          jsx: ts.JsxEmit.ReactJSX
        },
        fileName: filename.pathname,
        reportDiagnostics: false
      })

      return {
        format: "module",
        shortCircuit: true,
        source: transpiled.outputText
      }
    }

    return nextLoad(url, context)
  }
})

function parseBooleanFlag(value) {
  switch (value?.trim().toLowerCase()) {
    case "1":
    case "true":
    case "yes":
    case "on":
      return true
    default:
      return false
  }
}

function printHelp() {
  console.log(`Open Model Hub worker runtime

Usage:
  node scripts/run-worker.mjs [options]

Options:
  --slug=<worker-slug>
  --actor-id=<user-id>
  --poll-interval-ms=<ms>
  --heartbeat-interval-ms=<ms>
  --run-limit=<count>
  --exit-on-idle
  --once
  --help

Environment:
  OMH_WORKER_SLUG
  OMH_WORKER_ACTOR_ID
  OMH_WORKER_POLL_INTERVAL_MS
  OMH_WORKER_HEARTBEAT_INTERVAL_MS
  OMH_WORKER_RUN_LIMIT
  OMH_WORKER_EXIT_ON_IDLE
`)
}

function parseArgs(argv) {
  const options = {
    once: false,
    exitOnIdle: undefined,
    help: false
  }
  const errors = []

  for (const argument of argv) {
    if (argument === "--help") {
      options.help = true
      continue
    }

    if (argument === "--once") {
      options.once = true
      continue
    }

    if (argument === "--exit-on-idle") {
      options.exitOnIdle = true
      continue
    }

    const [flag, rawValue] = argument.split("=", 2)
    const value = rawValue?.trim()

    switch (flag) {
      case "--slug":
        options.slug = value
        break
      case "--actor-id":
        options.actorId = value
        break
      case "--poll-interval-ms":
        options.pollIntervalMs = value
        break
      case "--heartbeat-interval-ms":
        options.heartbeatIntervalMs = value
        break
      case "--run-limit":
        options.runLimit = value
        break
      default:
        errors.push(`Unknown argument: ${argument}`)
        break
    }
  }

  return { options, errors }
}

function parseIntegerValue(rawValue, fallback, constraints) {
  if (!rawValue) {
    return fallback
  }

  const parsed = Number.parseInt(rawValue, 10)

  if (!Number.isFinite(parsed) || parsed < constraints.min || parsed > constraints.max) {
    throw new Error(`${constraints.name} must be an integer between ${constraints.min} and ${constraints.max}.`)
  }

  return parsed
}

function getRuntimeConfig(argv) {
  const { options, errors } = parseArgs(argv)

  if (errors.length > 0) {
    throw new Error(`Invalid worker runtime arguments:\n- ${errors.join("\n- ")}`)
  }

  if (options.help) {
    return { help: true }
  }

  const slug = options.slug?.trim() || process.env.OMH_WORKER_SLUG?.trim()
  const actorId = options.actorId?.trim() || process.env.OMH_WORKER_ACTOR_ID?.trim()

  if (!slug) {
    errors.push("OMH_WORKER_SLUG is required.")
  }

  if (!actorId) {
    errors.push("OMH_WORKER_ACTOR_ID is required.")
  }

  let pollIntervalMs = 5000
  let heartbeatIntervalMs = 10000
  let runLimit = 10

  try {
    pollIntervalMs = parseIntegerValue(
      options.pollIntervalMs || process.env.OMH_WORKER_POLL_INTERVAL_MS,
      5000,
      { name: "OMH_WORKER_POLL_INTERVAL_MS", min: 1000, max: 300000 }
    )
    heartbeatIntervalMs = parseIntegerValue(
      options.heartbeatIntervalMs || process.env.OMH_WORKER_HEARTBEAT_INTERVAL_MS,
      10000,
      { name: "OMH_WORKER_HEARTBEAT_INTERVAL_MS", min: 1000, max: 300000 }
    )
    runLimit = parseIntegerValue(
      options.runLimit || process.env.OMH_WORKER_RUN_LIMIT,
      10,
      { name: "OMH_WORKER_RUN_LIMIT", min: 1, max: 20 }
    )
  } catch (error) {
    errors.push(error instanceof Error ? error.message : "Invalid numeric worker runtime configuration.")
  }

  if (heartbeatIntervalMs > pollIntervalMs) {
    heartbeatIntervalMs = pollIntervalMs
  }

  const exitOnIdle = options.exitOnIdle ?? parseBooleanFlag(process.env.OMH_WORKER_EXIT_ON_IDLE)

  if (errors.length > 0) {
    throw new Error(`Invalid Open Model Hub worker runtime configuration:\n- ${errors.join("\n- ")}`)
  }

  return {
    help: false,
    slug,
    actorId,
    pollIntervalMs,
    heartbeatIntervalMs,
    runLimit,
    exitOnIdle,
    once: options.once,
    runtimeId: `${os.hostname()}:${process.pid}`
  }
}

function waitForDelay(ms) {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms)
    timer.unref?.()
  })
}

function getErrorMessage(error) {
  return error instanceof Error ? error.message : String(error)
}

function isFatalWorkerError(error) {
  const message = getErrorMessage(error)

  return [
    "Worker not found",
    "Worker is disabled",
    "Worker is already running",
    "Actor not found"
  ].some((marker) => message.includes(marker))
}

const config = getRuntimeConfig(process.argv.slice(2))

if (config.help) {
  printHelp()
} else {
  const [
    { assertRuntimeEnvReady },
    { getWorkerBySlug, heartbeatWorker, runWorkerTick, setWorkerOffline },
    { logEvent },
    { recordQueueRunMetric, recordWorkerMetric },
    { prisma }
  ] = await Promise.all([
    import("@/lib/runtime-env"),
    import("@/lib/workers"),
    import("@/lib/logger"),
    import("@/lib/metrics"),
    import("@/lib/prisma")
  ])

  let shutdownRequested = false
  let shutdownReason = null
  let heartbeatTimer = null
  let runtimeRegistered = false
  let exitCode = 0

  function requestShutdown(reason, code = 0, error) {
    if (shutdownRequested) {
      exitCode = Math.max(exitCode, code)
      return
    }

    shutdownRequested = true
    shutdownReason = reason
    exitCode = Math.max(exitCode, code)

    logEvent(code === 0 ? "info" : "warn", "worker.runtime_shutdown_requested", {
      workerSlug: config.slug,
      runtimeId: config.runtimeId,
      reason,
      error: error ? getErrorMessage(error) : undefined
    })
  }

  process.on("SIGTERM", () => requestShutdown("sigterm", 0))
  process.on("SIGINT", () => requestShutdown("sigint", 0))
  process.on("unhandledRejection", (error) => {
    logEvent("error", "worker.runtime_unhandled_rejection", {
      workerSlug: config.slug,
      runtimeId: config.runtimeId,
      error
    })
    requestShutdown("unhandled_rejection", 1, error)
  })
  process.on("uncaughtException", (error) => {
    logEvent("error", "worker.runtime_uncaught_exception", {
      workerSlug: config.slug,
      runtimeId: config.runtimeId,
      error
    })
    requestShutdown("uncaught_exception", 1, error)
  })

  async function sendHeartbeat(source) {
    try {
      const worker = await heartbeatWorker(config.slug)
      recordWorkerMetric({ action: "heartbeat", status: "succeeded" })
      runtimeRegistered = true

      logEvent(source === "startup" ? "info" : "debug", "worker.runtime_heartbeat_recorded", {
        workerSlug: worker.slug,
        workerLabel: worker.label,
        runtimeId: config.runtimeId,
        source,
        status: worker.status,
        effectiveStatus: worker.effectiveStatus
      })

      return worker
    } catch (error) {
      recordWorkerMetric({ action: "heartbeat", status: "failed" })

      logEvent(isFatalWorkerError(error) ? "error" : "warn", "worker.runtime_heartbeat_failed", {
        workerSlug: config.slug,
        runtimeId: config.runtimeId,
        source,
        error
      })

      if (isFatalWorkerError(error)) {
        requestShutdown("fatal_heartbeat_error", 1, error)
      }

      return null
    }
  }

  async function runTick(source) {
    try {
      const result = await runWorkerTick({
        slug: config.slug,
        actorId: config.actorId,
        limit: config.runLimit
      })

      recordWorkerMetric({ action: "run", status: "succeeded" })
      recordQueueRunMetric({
        scope: result.summary.scopeLabel,
        scanned: result.summary.scanned,
        succeeded: result.summary.succeeded,
        failed: result.summary.failed
      })

      logEvent(
        result.summary.scanned > 0 || config.once ? "info" : "debug",
        "worker.runtime_tick_completed",
        {
          workerSlug: result.worker.slug,
          workerLabel: result.worker.label,
          runtimeId: config.runtimeId,
          source,
          summary: result.summary
        }
      )

      if (!config.once && config.exitOnIdle && result.summary.scanned === 0) {
        requestShutdown("idle_exit", 0)
      }

      return result
    } catch (error) {
      recordWorkerMetric({ action: "run", status: "failed" })

      logEvent(isFatalWorkerError(error) ? "error" : "warn", "worker.runtime_tick_failed", {
        workerSlug: config.slug,
        runtimeId: config.runtimeId,
        source,
        error
      })

      if (config.once) {
        exitCode = Math.max(exitCode, 1)
      }

      if (isFatalWorkerError(error)) {
        requestShutdown("fatal_tick_error", 1, error)
      }

      return null
    }
  }

  try {
    assertRuntimeEnvReady()

    const worker = await getWorkerBySlug(config.slug)

    if (!worker) {
      throw new Error(`Worker not found: ${config.slug}`)
    }

    if (!worker.enabled) {
      throw new Error(`Worker is disabled: ${config.slug}`)
    }

    if (worker.effectiveStatus === "running") {
      throw new Error(`Worker is already running: ${config.slug}`)
    }

    logEvent("info", "worker.runtime_started", {
      workerSlug: worker.slug,
      workerLabel: worker.label,
      runtimeId: config.runtimeId,
      pollIntervalMs: config.pollIntervalMs,
      heartbeatIntervalMs: config.heartbeatIntervalMs,
      runLimit: config.runLimit,
      exitOnIdle: config.exitOnIdle,
      once: config.once,
      scopeLabel: worker.resolvedScopeLabel
    })

    const initialHeartbeat = await sendHeartbeat("startup")

    if (!initialHeartbeat && shutdownRequested) {
      throw new Error(`Worker failed startup heartbeat: ${config.slug}`)
    }

    if (!config.once) {
      heartbeatTimer = setInterval(() => {
        if (shutdownRequested) {
          return
        }

        void sendHeartbeat("interval")
      }, config.heartbeatIntervalMs)
      heartbeatTimer.unref?.()
    }

    if (config.once) {
      const result = await runTick("once")

      if (result && (result.summary.failed > 0 || result.summary.staleFailed > 0)) {
        exitCode = Math.max(exitCode, 1)
      }

      requestShutdown("oneshot_complete", exitCode)
    } else {
      while (!shutdownRequested) {
        await runTick("poll")

        if (shutdownRequested) {
          break
        }

        await waitForDelay(config.pollIntervalMs)
      }
    }
  } catch (error) {
    exitCode = Math.max(exitCode, 1)

    logEvent("error", "worker.runtime_failed", {
      workerSlug: config.slug,
      runtimeId: config.runtimeId,
      error
    })
  } finally {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer)
    }

    if (runtimeRegistered) {
      try {
        const worker = await setWorkerOffline({
          slug: config.slug,
          lastError: exitCode === 0 ? null : undefined
        })

        logEvent(exitCode === 0 ? "info" : "warn", "worker.runtime_stopped", {
          workerSlug: worker.slug,
          workerLabel: worker.label,
          runtimeId: config.runtimeId,
          exitCode,
          reason: shutdownReason || (exitCode === 0 ? "completed" : "failed")
        })
      } catch (error) {
        exitCode = Math.max(exitCode, 1)
        logEvent("error", "worker.runtime_shutdown_failed", {
          workerSlug: config.slug,
          runtimeId: config.runtimeId,
          error
        })
      }
    }

    await prisma.$disconnect().catch((error) => {
      exitCode = Math.max(exitCode, 1)
      console.error(JSON.stringify({
        timestamp: new Date().toISOString(),
        level: "error",
        event: "worker.runtime_prisma_disconnect_failed",
        service: "open-model-hub",
        environment: process.env.NODE_ENV || "development",
        workerSlug: config.slug,
        runtimeId: config.runtimeId,
        error: getErrorMessage(error)
      }))
    })

    process.exitCode = exitCode
  }
}
