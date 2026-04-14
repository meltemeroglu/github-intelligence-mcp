import type { CiAnalyzeInput } from "./types.js";

export function buildCiIdempotencyKey(input: CiAnalyzeInput): string {
    return `github_actions|${input.owner}|${input.repo}|${input.branch ?? ""}|${input.runId ?? ""}|${input.jobId ?? ""}`;
}
