/**
 * Parse OpenHands event format to Paperclip events.
 * OpenHands outputs JSON lines with event types like:
 * - agent_start
 * - agent_end
 * - tool_call
 * - observation
 * - message
 */

export interface OpenHandsEvent {
  type: string;
  timestamp?: number;
  [key: string]: unknown;
}

export function parseOpenHandsEvent(line: string): OpenHandsEvent | null {
  try {
    const parsed = JSON.parse(line);
    if (parsed && typeof parsed === "object" && "type" in parsed) {
      return parsed as OpenHandsEvent;
    }
    return null;
  } catch {
    return null;
  }
}

export function isAgentStartEvent(event: OpenHandsEvent): boolean {
  return event.type === "agent_start";
}

export function isAgentEndEvent(event: OpenHandsEvent): boolean {
  return event.type === "agent_end";
}

export function isToolCallEvent(event: OpenHandsEvent): boolean {
  return event.type === "tool_call";
}

export function isObservationEvent(event: OpenHandsEvent): boolean {
  return event.type === "observation";
}

export function isMessageEvent(event: OpenHandsEvent): boolean {
  return event.type === "message";
}

export function extractToolName(event: OpenHandsEvent): string | null {
  if (isToolCallEvent(event)) {
    return typeof event.name === "string" ? event.name : null;
  }
  return null;
}

export function extractToolInput(event: OpenHandsEvent): Record<string, unknown> | null {
  if (isToolCallEvent(event)) {
    return typeof event.parameters === "object" && event.parameters !== null
      ? (event.parameters as Record<string, unknown>)
      : null;
  }
  return null;
}

export function extractObservation(event: OpenHandsEvent): string | null {
  if (isObservationEvent(event)) {
    return typeof event.content === "string" ? event.content : null;
  }
  return null;
}

export function extractMessage(event: OpenHandsEvent): string | null {
  if (isMessageEvent(event)) {
    return typeof event.content === "string" ? event.content : null;
  }
  return null;
}

export function describeOpenHandsFailure(output: string): string | null {
  // Look for common error patterns in output
  const lines = output.split("\n");
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.toLowerCase().includes("error")) {
      return trimmed;
    }
  }
  return null;
}
