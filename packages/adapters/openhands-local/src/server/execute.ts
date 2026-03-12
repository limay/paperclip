import type { AdapterExecutionContext, AdapterExecutionResult, AdapterTestEnvironmentResult } from "@paperclipai/adapter-utils";
import type { RunProcessResult } from "@paperclipai/adapter-utils/server-utils";
import {
  asString,
  asNumber,
  parseObject,
  buildPaperclipEnv,
  redactEnvForLogs,
  ensureAbsoluteDirectory,
  runChildProcess,
} from "@paperclipai/adapter-utils/server-utils";

interface OpenHandsExecutionInput {
  runId: string;
  agent: AdapterExecutionContext["agent"];
  config: Record<string, unknown>;
  context: Record<string, unknown>;
  authToken?: string;
}

interface OpenHandsRuntimeConfig {
  image: string;
  model: string;
  workspaceDir: string | null;
  env: Record<string, string>;
  timeoutSec: number;
  graceSec: number;
  instructionsFilePath: string | null;
}

async function buildOpenHandsRuntimeConfig(input: OpenHandsExecutionInput): Promise<OpenHandsRuntimeConfig> {
  const { runId, agent, config, context, authToken } = input;

  const image = asString(config.image, "openhands/agent:latest");
  const model = asString(config.model, "anthropic/claude-sonnet-4-20250514");
  const workspaceDir = asString(config.workspaceDir, null);
  const timeoutSec = asNumber(config.timeoutSec, 600);
  const graceSec = asNumber(config.graceSec, 30);
  const instructionsFilePath = asString(config.instructionsFilePath, null);

  // Build the environment with Paperclip vars
  const env: Record<string, string> = { ...buildPaperclipEnv(agent) };
  env.PAPERCLIP_RUN_ID = runId;

  // Add API key from auth token
  const envConfig = parseObject(config.env);
  const hasExplicitApiKey = typeof envConfig.PAPERCLIP_API_KEY === "string" && envConfig.PAPERCLIP_API_KEY.trim().length > 0;
  if (!hasExplicitApiKey && authToken) {
    env.PAPERCLIP_API_KEY = authToken;
  }

  // Add task ID if present
  const taskId =
    (typeof context.taskId === "string" && context.taskId.trim().length > 0 && context.taskId.trim()) ||
    (typeof context.issueId === "string" && context.issueId.trim().length > 0 && context.issueId.trim()) ||
    null;
  const wakeReason =
    typeof context.wakeReason === "string" && context.wakeReason.trim().length > 0
      ? context.wakeReason.trim()
      : null;
  const wakeCommentId =
    (typeof context.wakeCommentId === "string" && context.wakeCommentId.trim().length > 0 && context.wakeCommentId.trim()) ||
    (typeof context.commentId === "string" && context.commentId.trim().length > 0 && context.commentId.trim()) ||
    null;
  const approvalId =
    typeof context.approvalId === "string" && context.approvalId.trim().length > 0
      ? context.approvalId.trim()
      : null;
  const approvalStatus =
    typeof context.approvalStatus === "string" && context.approvalStatus.trim().length > 0
      ? context.approvalStatus.trim()
      : null;
  const linkedIssueIds = Array.isArray(context.issueIds)
    ? context.issueIds.filter((value): value is string => typeof value === "string" && value.trim().length > 0)
    : [];

  if (taskId) {
    env.PAPERCLIP_TASK_ID = taskId;
  }
  if (wakeReason) {
    env.PAPERCLIP_WAKE_REASON = wakeReason;
  }
  if (wakeCommentId) {
    env.PAPERCLIP_WAKE_COMMENT_ID = wakeCommentId;
  }
  if (approvalId) {
    env.PAPERCLIP_APPROVAL_ID = approvalId;
  }
  if (approvalStatus) {
    env.PAPERCLIP_APPROVAL_STATUS = approvalStatus;
  }
  if (linkedIssueIds.length > 0) {
    env.PAPERCLIP_LINKED_ISSUE_IDS = linkedIssueIds.join(",");
  }

  // Add model configuration
  env.OPENHANDS_MODEL = model;

  // Add custom environment variables from config
  for (const [key, value] of Object.entries(envConfig)) {
    if (typeof value === "string") {
      env[key] = value;
    }
  }

  // Verify workspace directory exists if specified
  if (workspaceDir) {
    await ensureAbsoluteDirectory(workspaceDir, { createIfMissing: false });
  }

  return {
    image,
    model,
    workspaceDir,
    env,
    timeoutSec,
    graceSec,
    instructionsFilePath,
  };
}

function buildDockerArgs(config: OpenHandsRuntimeConfig): string[] {
  const args = ["run", "--rm"];

  // Add timeout
  args.push("--stop-timeout", String(config.graceSec));

  // Add environment variables
  for (const [key, value] of Object.entries(config.env)) {
    args.push("-e", `${key}=${value}`);
  }

  // Mount workspace if specified
  if (config.workspaceDir) {
    args.push("-v", `${config.workspaceDir}:/workspace`);
  }

  // Add instructions file if specified
  if (config.instructionsFilePath) {
    args.push("-e", `OPENHANDS_INSTRUCTIONS_FILE=${config.instructionsFilePath}`);
  }

  // Add the image
  args.push(config.image);

  return args;
}

export async function execute(
  ctx: {
    runId: string;
    agent: AdapterExecutionContext["agent"];
    config: Record<string, unknown>;
    context: Record<string, unknown>;
    runtime: { sessionId: string | null; sessionParams: Record<string, unknown> | null };
  },
  onLog: (stream: "stdout" | "stderr", chunk: string) => Promise<void>,
  onMeta?: (meta: Record<string, unknown>) => Promise<void>,
): Promise<AdapterExecutionResult> {
  const { runId, agent, config, context, runtime } = ctx;
  const authToken = (ctx as AdapterExecutionContext).authToken;

  const runtimeConfig = await buildOpenHandsRuntimeConfig({
    runId,
    agent,
    config,
    context,
    authToken,
  });

  const { image, workspaceDir, env, timeoutSec, graceSec } = runtimeConfig;
  const dockerArgs = buildDockerArgs(runtimeConfig);

  // Get the effective working directory
  const cwd = workspaceDir || process.cwd();

  if (onMeta) {
    await onMeta({
      adapterType: "openhands_local",
      command: "docker",
      commandArgs: dockerArgs,
      commandNotes: `Running OpenHands container with image: ${image}`,
      env: redactEnvForLogs(env),
      context,
    });
  }

  // Run docker run command
  const proc = await runChildProcess(runId, "docker", dockerArgs, {
    cwd,
    env,
    timeoutSec,
    graceSec,
    onLog,
  });

  // Parse the output to extract relevant information
  // OpenHands outputs JSON events that can be parsed
  const resultJson = parseOpenHandsOutput(proc.stdout, proc.stderr);

  if (proc.timedOut) {
    return {
      exitCode: proc.exitCode,
      signal: proc.signal,
      timedOut: true,
      errorMessage: `Timed out after ${timeoutSec}s`,
      errorCode: "timeout",
    };
  }

  return {
    exitCode: proc.exitCode,
    signal: proc.signal,
    timedOut: false,
    errorMessage: (proc.exitCode ?? 0) !== 0 ? `Container exited with code ${proc.exitCode ?? -1}` : null,
    resultJson,
    summary: extractSummary(proc.stdout, proc.stderr),
    provider: extractProvider(runtimeConfig.model),
    model: runtimeConfig.model,
  };
}

function parseOpenHandsOutput(stdout: string, stderr: string): Record<string, unknown> {
  // Try to parse JSON from stdout (OpenHands outputs JSON events)
  const lines = stdout.split("\n").filter(Boolean);
  const events: unknown[] = [];

  for (const line of lines) {
    try {
      const parsed = JSON.parse(line);
      events.push(parsed);
    } catch {
      // Not JSON, ignore
    }
  }

  return {
    stdout,
    stderr,
    events,
  };
}

function extractSummary(stdout: string, stderr: string): string {
  // Try to extract summary from OpenHands output
  const combined = stdout + "\n" + stderr;
  const lines = combined.split("\n");

  // Look for common summary patterns
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i].trim();
    if (line.includes("completed") || line.includes("finished") || line.includes("success")) {
      return line;
    }
  }

  // Return last non-empty line as fallback
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i].trim();
    if (line.length > 0) {
      return line;
    }
  }

  return "";
}

function extractProvider(model: string): string {
  if (model.startsWith("anthropic/")) return "anthropic";
  if (model.startsWith("openai/")) return "openai";
  if (model.startsWith("google/")) return "google";
  return "unknown";
}

export async function testEnvironment(): Promise<AdapterTestEnvironmentResult> {
  // Check if docker is available
  const result: AdapterTestEnvironmentResult = {
    ok: false,
    message: "",
  };

  try {
    const proc = await runChildProcess(
      "test-docker",
      "docker",
      ["--version"],
      {
        cwd: process.cwd(),
        env: {},
        timeoutSec: 10,
        graceSec: 5,
        onLog: async () => {},
      },
    );

    if (proc.exitCode === 0) {
      result.ok = true;
      result.message = proc.stdout.trim();
    } else {
      result.message = "Docker is not available";
    }
  } catch (err) {
    result.message = `Failed to run Docker: ${err instanceof Error ? err.message : String(err)}`;
  }

  return result;
}

export const sessionCodec = {
  deserialize(raw: unknown) {
    return null; // No session persistence for now
  },
  serialize(params: Record<string, unknown> | null) {
    return null;
  },
  getDisplayId(params: Record<string, unknown> | null) {
    return null;
  },
};
