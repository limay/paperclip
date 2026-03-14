import type { CreateConfigValues } from "@paperclipai/adapter-utils";

export { parseOpenHandsStdoutLine } from "./parse-stdout.js";

export function buildOpenHandsLocalConfig(values: CreateConfigValues | Record<string, unknown>): Record<string, unknown> {
  const v = values as Record<string, unknown>;
  return {
    image: (v.image as string) || "openhands/agent:latest",
    model: (v.model as string) || "anthropic/claude-sonnet-4-20250514",
    instructionsFilePath: typeof v.instructionsFilePath === "string" ? v.instructionsFilePath : undefined,
    workspaceDir: typeof v.workspaceDir === "string" ? v.workspaceDir : undefined,
    timeoutSec: typeof v.timeoutSec === "number" ? v.timeoutSec : 600,
    graceSec: typeof v.graceSec === "number" ? v.graceSec : 30,
    env: typeof v.env === "object" && v.env !== null ? (v.env as Record<string, string>) : undefined,
  };
}
