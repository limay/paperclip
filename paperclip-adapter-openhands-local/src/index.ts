export const type = "openhands_local";
export const label = "OpenHands (local Docker)";

export const models = [
  { id: "anthropic/claude-sonnet-4-20250514", label: "Claude Sonnet 4" },
  { id: "anthropic/claude-haiku-4-20250514", label: "Claude Haiku 4" },
  { id: "openai/gpt-4o", label: "GPT-4o" },
  { id: "openai/gpt-4o-mini", label: "GPT-4o Mini" },
];

export const agentConfigurationDoc = `# openhands_local agent configuration

Adapter: openhands_local

Core fields:
- image (string, optional): Docker image to use (default: "openhands/agent:latest")
- model (string, optional): Model id from the above list
- instructionsFilePath (string, optional): absolute path to a markdown instructions file injected at runtime
- timeoutSec (number, optional): run timeout in seconds (default: 600)
- graceSec (number, optional): SIGTERM grace period in seconds (default: 30)
- env (object, optional): KEY=VALUE environment variables to pass to container
- workspaceDir (string, optional): absolute path to mount as workspace in container

Operational fields:
- timeoutSec (number, optional): run timeout in seconds
- graceSec (number, optional): SIGTERM grace period in seconds

Notes:
- Requires Docker daemon running on the host machine
- Container receives PAPERCLIP_* environment variables for API communication
- Communication pattern identical to other local adapters (heartbeat, checkout, update, comment, cost)
- Workspace directory can be mounted for file access
`;
