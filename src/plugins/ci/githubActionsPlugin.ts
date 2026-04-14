import {
    analyzeCIError,
    getFailedCiDetails,
} from "../../services/github.js";
import { githubJobLogsZipToText } from "../../utils/jobLogsZip.js";
import { buildCiIdempotencyKey } from "./dedupeKey.js";
import type {
    CiAnalyzeInput,
    CiAnalyzeOutput,
    CiReadOnlyPlugin,
} from "./types.js";
import { GITHUB_ACTIONS_CI_PLUGIN_ID } from "./types.js";

const MAX_CHARS_FOR_ANALYSIS = 350_000;
const EXCERPT_CHARS = 72_000;

function tail(s: string, maxLen: number): string {
    if (s.length <= maxLen) {
        return s;
    }
    return s.slice(-maxLen);
}

async function runAnalyze(input: CiAnalyzeInput): Promise<CiAnalyzeOutput> {
    const idempotencyKey = buildCiIdempotencyKey(input);

    const payload = await getFailedCiDetails(input.owner, input.repo, {
        branch: input.branch,
        runId: input.runId,
        jobId: input.jobId,
    });

    if (!payload) {
        return {
            found: false,
            pluginId: GITHUB_ACTIONS_CI_PLUGIN_ID,
            idempotencyKey,
            message:
                "No failed workflow run with failed jobs found for this query (or run has no failed jobs).",
        };
    }

    let mergedLog: string;
    try {
        mergedLog = githubJobLogsZipToText(payload.logsZip);
    } catch (e) {
        const msg = e instanceof Error ? e.message : "Failed to unpack job log ZIP";
        throw new Error(msg);
    }

    const mergedLogCharCount = mergedLog.length;
    const textForAnalysis = tail(mergedLog, MAX_CHARS_FOR_ANALYSIS);
    const analysisTruncated = mergedLogCharCount > MAX_CHARS_FOR_ANALYSIS;
    const analysis = analyzeCIError(textForAnalysis);
    const logExcerpt = tail(mergedLog, EXCERPT_CHARS);
    const logExcerptTruncated = mergedLogCharCount > EXCERPT_CHARS;

    const hints: string[] = [];
    if (payload.stale) {
        hints.push(
            "This failure is not on the current branch tip; someone may have pushed since. Re-run or sync before fixing."
        );
    }
    if (analysisTruncated) {
        hints.push(
            `Log was truncated to the last ${MAX_CHARS_FOR_ANALYSIS} characters for pattern analysis.`
        );
    }

    return {
        found: true,
        pluginId: GITHUB_ACTIONS_CI_PLUGIN_ID,
        idempotencyKey,
        ci: {
            branch: payload.branch,
            branchTipSha: payload.branchTipSha,
            runHeadSha: payload.runHeadSha,
            stale: payload.stale,
            runId: payload.runId,
            runUpdatedAt: payload.runUpdatedAt,
            workflowName: payload.workflowName,
            runHtmlUrl: payload.runHtmlUrl,
            failedJobs: payload.failedJobs,
            selectedJobId: payload.selectedJobId,
            selectedJobName: payload.selectedJobName,
        },
        analysis,
        logExcerpt,
        logExcerptTruncated,
        mergedLogCharCount,
        analysisUsedTailOnly: analysisTruncated,
        hints,
    };
}

export const githubActionsCiPlugin: CiReadOnlyPlugin = {
    id: GITHUB_ACTIONS_CI_PLUGIN_ID,
    mode: "read_only",
    analyze(input: CiAnalyzeInput): Promise<CiAnalyzeOutput> {
        return runAnalyze(input);
    },
};
