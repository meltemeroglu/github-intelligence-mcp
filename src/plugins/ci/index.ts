import { githubActionsCiPlugin } from "./githubActionsPlugin.js";
import type { CiReadOnlyPlugin } from "./types.js";
import { GITHUB_ACTIONS_CI_PLUGIN_ID } from "./types.js";

const registry = new Map<string, CiReadOnlyPlugin>([
    [GITHUB_ACTIONS_CI_PLUGIN_ID, githubActionsCiPlugin],
]);

export function getCiReadOnlyPlugin(id: string): CiReadOnlyPlugin | undefined {
    return registry.get(id);
}

export function getDefaultCiReadOnlyPlugin(): CiReadOnlyPlugin {
    return githubActionsCiPlugin;
}

export { githubActionsCiPlugin } from "./githubActionsPlugin.js";
export { GITHUB_ACTIONS_CI_PLUGIN_ID } from "./types.js";
export { buildCiIdempotencyKey } from "./dedupeKey.js";
export type {
    CiAnalyzeInput,
    CiAnalyzeOutput,
    CiReadOnlyPlugin,
} from "./types.js";
