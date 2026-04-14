import { z } from "zod";
import { getDefaultCiReadOnlyPlugin } from "../../plugins/ci/index.js";
import { errorResponse, successResponse } from "../../utils/response.js";
import { auditLog } from "../../utils/audit.js";

export const getFailedCiAnalysisConfig = {
    name: "github_get_failed_ci_analysis",
    definition: {
        title: "GitHub failed CI log analysis (Actions plugin)",
        description:
            "Read-only GitHub Actions analysis: latest failed run on a branch, or pinned run_id/job_id. Returns job-level failure list, log excerpt, pattern analysis, stale hint, and idempotencyKey.",
        inputSchema: z.object({
            owner: z.string(),
            repo: z.string(),
            branch: z.string().optional(),
            run_id: z.number().int().positive().optional(),
            job_id: z.number().int().positive().optional(),
        }),
        type: "read",
    },
};

export async function getFailedCiAnalysisHandler({
    owner,
    repo,
    branch,
    run_id,
    job_id,
}: {
    owner: string;
    repo: string;
    branch?: string;
    run_id?: number;
    job_id?: number;
}) {
    const plugin = getDefaultCiReadOnlyPlugin();
    const input = {
        owner,
        repo,
        branch,
        runId: run_id,
        jobId: job_id,
    };

    try {
        const result = await plugin.analyze(input);

        auditLog({
            tool: "github_get_failed_ci_analysis",
            status: "success",
            details: {
                owner,
                repo,
                branch,
                run_id,
                job_id,
                found: result.found,
                pluginId: result.pluginId,
            },
        });

        return successResponse(result);
    } catch (error) {
        const message =
            error instanceof Error ? error.message : "Unknown CI analysis error";

        auditLog({
            tool: "github_get_failed_ci_analysis",
            status: "error",
            details: { owner, repo, branch, run_id, job_id, message },
        });

        return errorResponse(message);
    }
}
