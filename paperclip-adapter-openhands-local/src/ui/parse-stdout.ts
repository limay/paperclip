import type { TranscriptEntry } from "@paperclipai/adapter-utils";

interface OpenHandsEvent {
  type: string;
  [key: string]: unknown;
}

function parseEvent(line: string): OpenHandsEvent | null {
  try {
    const parsed = JSON.parse(line);
    if (parsed && typeof parsed === "object" && "type" in parsed) return parsed as OpenHandsEvent;
    return null;
  } catch {
    return null;
  }
}

export function parseOpenHandsStdoutLine(line: string, ts: string): TranscriptEntry[] {
  const event = parseEvent(line);
  if (!event) {
    const trimmed = line.trim();
    return trimmed ? [{ kind: "stdout", ts, text: line }] : [];
  }

  switch (event.type) {
    case "message": {
      const text = typeof event.content === "string" ? event.content.trim() : "";
      return text ? [{ kind: "assistant", ts, text }] : [];
    }
    case "observation": {
      const text = typeof event.content === "string" ? event.content.trim() : "";
      return text ? [{ kind: "assistant", ts, text }] : [];
    }
    case "tool_call": {
      const name = typeof event.name === "string" ? event.name : "tool";
      const input =
        typeof event.parameters === "object" && event.parameters !== null
          ? (event.parameters as Record<string, unknown>)
          : {};
      return [{ kind: "tool_call", ts, name, input }];
    }
    case "agent_start":
      return [{ kind: "system", ts, text: "Agent started" }];
    case "agent_end":
      return [{ kind: "system", ts, text: "Agent finished" }];
    default:
      return [{ kind: "stdout", ts, text: line }];
  }
}
