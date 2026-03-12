// UI components for OpenHands local adapter
// Currently no UI-specific components needed

export interface OpenHandsUIConfig {
  image: string;
  model: string;
}

export function buildOpenHandsLocalConfig(config: Record<string, unknown>): OpenHandsUIConfig {
  return {
    image: (config.image as string) || "openhands/agent:latest",
    model: (config.model as string) || "anthropic/claude-sonnet-4-20250514",
  };
}
