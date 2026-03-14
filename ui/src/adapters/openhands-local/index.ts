import type { UIAdapterModule } from "../types";
import { parseOpenHandsStdoutLine, buildOpenHandsLocalConfig } from "@limay/paperclip-adapter-openhands-local/ui";
import { OpenHandsLocalConfigFields } from "./config-fields";

export const openHandsLocalUIAdapter: UIAdapterModule = {
  type: "openhands_local",
  label: "OpenHands (local Docker)",
  parseStdoutLine: parseOpenHandsStdoutLine,
  ConfigFields: OpenHandsLocalConfigFields,
  buildAdapterConfig: buildOpenHandsLocalConfig,
};
