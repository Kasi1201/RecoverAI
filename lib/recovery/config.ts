import "server-only";
import { readAIConfig, type AIConfig } from "./config-core";
export type { AIConfig } from "./config-core";

export function getAIConfig(): AIConfig {
  return readAIConfig(process.env);
}
