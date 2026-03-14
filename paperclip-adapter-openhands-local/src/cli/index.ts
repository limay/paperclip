export interface OpenHandsStreamEvent {
  type: string;
  content?: string;
  timestamp?: number;
}

function parseEvent(line: string): OpenHandsStreamEvent | null {
  try {
    const parsed = JSON.parse(line);
    if (parsed && typeof parsed === "object" && "type" in parsed) return parsed as OpenHandsStreamEvent;
    return null;
  } catch {
    return null;
  }
}

export function printOpenHandsStreamEvent(line: string, _debug: boolean): void {
  const event = parseEvent(line);
  if (!event) {
    const trimmed = line.trim();
    if (trimmed) console.log(trimmed);
    return;
  }

  const timestamp = event.timestamp ? new Date(event.timestamp).toISOString() : new Date().toISOString();

  switch (event.type) {
    case "agent_start":
      console.log(`[${timestamp}] 🤖 Agent started`);
      break;
    case "agent_end":
      console.log(`[${timestamp}] ✅ Agent finished`);
      break;
    case "tool_call":
      console.log(`[${timestamp}] 🔧 Tool: ${event.content || "unknown"}`);
      break;
    case "observation":
      console.log(`[${timestamp}] 📝 ${event.content || ""}`);
      break;
    case "message":
      console.log(`[${timestamp}] 💬 ${event.content || ""}`);
      break;
    default:
      if (event.content) {
        console.log(`[${timestamp}] ${event.content}`);
      }
  }
}
