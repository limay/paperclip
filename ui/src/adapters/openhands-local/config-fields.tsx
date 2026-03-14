import type { AdapterConfigFieldsProps } from "../types";
import { Field, DraftInput } from "../../components/agent-config-primitives";
import { ChoosePathButton } from "../../components/PathInstructionsModal";

const inputClass =
  "w-full rounded-md border border-border px-2.5 py-1.5 bg-transparent outline-none text-sm font-mono placeholder:text-muted-foreground/40";
const instructionsFileHint =
  "Absolute path to a markdown file (e.g. AGENTS.md) that defines this agent's behavior. Injected at runtime.";
const imageHint = "Docker image to use (default: openhands/agent:latest).";
const workspaceDirHint = "Absolute path on the host to mount as /workspace in the container.";

export function OpenHandsLocalConfigFields({
  isCreate,
  values,
  set,
  config,
  eff,
  mark,
}: AdapterConfigFieldsProps) {
  const v = values as Record<string, unknown> | null;
  const setPatch = set as ((patch: Record<string, unknown>) => void) | null;
  return (
    <>
      <Field label="Docker image" hint={imageHint}>
        <DraftInput
          value={
            isCreate
              ? (v?.image as string) ?? "openhands/agent:latest"
              : eff("adapterConfig", "image", String(config.image ?? "openhands/agent:latest"))
          }
          onCommit={(val) =>
            isCreate ? setPatch?.({ image: val || "openhands/agent:latest" }) : mark("adapterConfig", "image", val || undefined)
          }
          immediate
          className={inputClass}
          placeholder="openhands/agent:latest"
        />
      </Field>
      <Field label="Agent instructions file" hint={instructionsFileHint}>
        <div className="flex items-center gap-2">
          <DraftInput
            value={
              isCreate
                ? (v?.instructionsFilePath as string) ?? ""
                : eff("adapterConfig", "instructionsFilePath", String(config.instructionsFilePath ?? ""))
            }
            onCommit={(val) =>
              isCreate ? setPatch?.({ instructionsFilePath: val }) : mark("adapterConfig", "instructionsFilePath", val || undefined)
            }
            immediate
            className={inputClass}
            placeholder="/absolute/path/to/AGENTS.md"
          />
          <ChoosePathButton />
        </div>
      </Field>
      <Field label="Workspace directory" hint={workspaceDirHint}>
        <DraftInput
          value={
            isCreate
              ? (v?.workspaceDir as string) ?? ""
              : eff("adapterConfig", "workspaceDir", String(config.workspaceDir ?? ""))
          }
          onCommit={(val) =>
            isCreate ? setPatch?.({ workspaceDir: val }) : mark("adapterConfig", "workspaceDir", val || undefined)
          }
          immediate
          className={inputClass}
          placeholder="/path/to/workspace"
        />
      </Field>
    </>
  );
}
