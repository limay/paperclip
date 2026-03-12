// CLI support for OpenHands local adapter

export interface OpenHandsStreamEvent {
  type: string;
  content?: string;
  timestamp?: number;
}

export function printOpenHandsStreamEvent(event: OpenHandsStreamEvent): void {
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
