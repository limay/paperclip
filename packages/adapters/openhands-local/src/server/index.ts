export { execute, testEnvironment } from "./execute.js";
export { parseOpenHandsEvent, describeOpenHandsFailure } from "./parse.js";
import type { AdapterSessionCodec } from "@paperclipai/adapter-utils";

export const sessionCodec: AdapterSessionCodec = {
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
