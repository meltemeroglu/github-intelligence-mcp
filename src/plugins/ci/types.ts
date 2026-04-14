export const GITHUB_ACTIONS_CI_PLUGIN_ID = "github_actions" as const;

export type CiReadOnlyPluginId = typeof GITHUB_ACTIONS_CI_PLUGIN_ID;

export type CiAnalyzeInput = {
    owner: string;
    repo: string;
    branch?: string;
    /** Pin workflow run (stable across retries; same input → same GitHub resource). */
    runId?: number;
    /** Pin job within that run; must be a failed job. */
    jobId?: number;
};

export type CiFailedJobInfo = {
    id: number;
    name: string;
    conclusion: string | null;
    started_at: string | null;
    completed_at: string | null;
};

export type CiPatternAnalysis = {
    type: string;
    errors: unknown[];
};

export type CiAnalyzeFound = {
    found: true;
    pluginId: CiReadOnlyPluginId;
    /** Stable key for dedup / client logs; no server-side session state. */
    idempotencyKey: string;
    ci: {
        branch: string;
        branchTipSha: string;
        runHeadSha: string;
        stale: boolean;
        runId: number;
        runUpdatedAt: string;
        workflowName: string;
        runHtmlUrl: string;
        failedJobs: CiFailedJobInfo[];
        selectedJobId: number;
        selectedJobName: string;
    };
    analysis: CiPatternAnalysis;
    logExcerpt: string;
    logExcerptTruncated: boolean;
    mergedLogCharCount: number;
    analysisUsedTailOnly: boolean;
    hints: string[];
};

export type CiAnalyzeNotFound = {
    found: false;
    pluginId: CiReadOnlyPluginId;
    idempotencyKey: string;
    message: string;
};

export type CiAnalyzeOutput = CiAnalyzeFound | CiAnalyzeNotFound;

export interface CiReadOnlyPlugin {
    readonly id: CiReadOnlyPluginId;
    readonly mode: "read_only";
    analyze(input: CiAnalyzeInput): Promise<CiAnalyzeOutput>;
}
