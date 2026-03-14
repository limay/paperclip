import type {
  AdapterExecutionContext,
  AdapterExecutionResult,
  AdapterEnvironmentTestResult,
  AdapterEnvironmentCheck,
} from "@paperclipai/adapter-utils";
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
  const workspaceDirRaw = asString(config.workspaceDir, "");
  const workspaceDir = workspaceDirRaw.trim() || null;
  const timeoutSec = asNumber(config.timeoutSec, 600);
  const graceSec = asNumber(config.graceSec, 30);
  const instructionsFilePathRaw = asString(config.instructionsFilePath, "");
  const instructionsFilePath = instructionsFilePathRaw.trim() || null;

  const env: Record<string, string> = { ...buildPaperclipEnv(agent) };
  env.PAPERCLIP_RUN_ID = runId;

  const envConfig = parseObject(config.env);
  const hasExplicitApiKey = typeof envConfig.PAPERCLIP_API_KEY === "string" && envConfig.PAPERCLIP_API_KEY.trim().length > 0;
  if (!hasExplicitApiKey && authToken) {
    env.PAPERCLIP_API_KEY = authToken;
  }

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

  if (taskId) env.PAPERCLIP_TASK_ID = taskId;
  if (wakeReason) env.PAPERCLIP_WAKE_REASON = wakeReason;
  if (wakeCommentId) env.PAPERCLIP_WAKE_COMMENT_ID = wakeCommentId;
  if (approvalId) env.PAPERCLIP_APPROVAL_ID = approvalId;
  if (approvalStatus) env.PAPERCLIP_APPROVAL_STATUS = approvalStatus;
  if (linkedIssueIds.length > 0) env.PAPERCLIP_LINKED_ISSUE_IDS = linkedIssueIds.join(",");

  env.OPENHANDS_MODEL = model;

  for (const [key, value] of Object.entries(envConfig)) {
    if (typeof value === "string") env[key] = value;
  }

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
  args.push("--stop-timeout", String(config.graceSec));
  for (const [key, value] of Object.entries(config.env)) {
    args.push("-e", `${key}=${value}`);
  }
  if (config.workspaceDir) {
    args.push("-v", `${config.workspaceDir}:/workspace`);
  }
  if (config.instructionsFilePath) {
    args.push("-e", `OPENHANDS_INSTRUCTIONS_FILE=${config.instructionsFilePath}`);
  }
  args.push(config.image);
  return args;
}

function parseOpenHandsOutput(stdout: string, stderr: string): Record<string, unknown> {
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
  return { stdout, stderr, events };
}

function extractSummary(stdout: string, stderr: string): string {
  const combined = stdout + "\n" + stderr;
  const lines = combined.split("\n");
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i].trim();
    if (line.includes("completed") || line.includes("finished") || line.includes("success")) return line;
  }
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i].trim();
    if (line.length > 0) return line;
  }
  return "";
}

function extractProvider(model: string): string {
  if (model.startsWith("anthropic/")) return "anthropic";
  if (model.startsWith("openai/")) return "openai";
  if (model.startsWith("google/")) return "google";
  return "unknown";
}

export async function execute(ctx: AdapterExecutionContext): Promise<AdapterExecutionResult> {
  const { runId, agent, config, context, onLog, onMeta, authToken } = ctx;

  const runtimeConfig = await buildOpenHandsRuntimeConfig({
    runId,
    agent,
    config,
    context,
    authToken,
  });

  const { image, workspaceDir, env, timeoutSec, graceSec } = runtimeConfig;
  const dockerArgs = buildDockerArgs(runtimeConfig);
  const cwd = workspaceDir || process.cwd();

  if (onMeta) {
    await onMeta({
      adapterType: "openhands_local",
      command: "docker",
      commandArgs: dockerArgs,
      commandNotes: [`Running OpenHands container with image: ${image}`],
      env: redactEnvForLogs(env),
      context,
    });
  }

  const proc = await runChildProcess(runId, "docker", dockerArgs, {
    cwd,
    env,
    timeoutSec,
    graceSec,
    onLog,
  });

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

export async function testEnvironment(ctx: {
  companyId: string;
  adapterType: string;
  config: Record<string, unknown>;
}): Promise<AdapterEnvironmentTestResult> {
  const checks: AdapterEnvironmentCheck[] = [];
  try {
    const proc = await runChildProcess(
      "test-docker",
      "docker",
      ["--version"],
      { cwd: process.cwd(), env: {}, timeoutSec: 10, graceSec: 5, onLog: async () => {} },
    );
    if (proc.exitCode === 0) {
      checks.push({ code: "docker_available", level: "info", message: proc.stdout.trim() });
    } else {
      checks.push({ code: "docker_unavailable", level: "error", message: "Docker is not available" });
    }
  } catch (err) {
    checks.push({
      code: "docker_error",
      level: "error",
      message: `Failed to run Docker: ${err instanceof Error ? err.message : String(err)}`,
    });
  }
  const status: AdapterEnvironmentTestResult["status"] = checks.some((c) => c.level === "error") ? "fail" : checks.some((c) => c.level === "warn") ? "warn" : "pass";
  return {
    adapterType: ctx.adapterType,
    status,
    checks,
    testedAt: new Date().toISOString(),
  };
}

export const sessionCodec = {
  deserialize(raw: unknown) {
    return null;
  },
  serialize(params: Record<string, unknown> | null) {
    return null;
  },
  getDisplayId(params: Record<string, unknown> | null) {
    return null;
  },
};
