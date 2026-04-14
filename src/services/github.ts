const GITHUB_API_BASE = "https://api.github.com";

function getHeaders() {
    const token = process.env.GITHUB_TOKEN;
    const headers: Record<string, string> = {
        Accept: "application/vnd.github+json",
        "User-Agent": "github-intelligence-mcp",
    };

    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }

    return headers;
}

async function fetchWithTimeout(
    url: string,
    options: RequestInit = {},
    timeoutMs = 10000
) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
        const response = await fetch(url, {
            ...options,
            signal: controller.signal,
        });

        return response;
    } finally {
        clearTimeout(timeout);
    }
}

async function handleResponse(response: Response) {
    if (!response.ok) {
        const text = await response.text();
        throw new Error(`GitHub API error ${response.status}: ${text}`);
    }

    return response.json();
}

export async function fetchRepo(owner: string, repo: string) {
    const response = await fetchWithTimeout(
        `${GITHUB_API_BASE}/repos/${owner}/${repo}`,
        {
            headers: getHeaders(),
        }
    );

    return handleResponse(response);
}

export async function fetchRecentCommits(
    owner: string,
    repo: string,
    limit: number
) {
    const response = await fetchWithTimeout(
        `${GITHUB_API_BASE}/repos/${owner}/${repo}/commits?per_page=${limit}`,
        {
            headers: getHeaders(),
        }
    );

    return handleResponse(response);
}

export async function fetchIssueByNumber(
    owner: string,
    repo: string,
    issueNumber: number
) {
    const response = await fetchWithTimeout(
        `${GITHUB_API_BASE}/repos/${owner}/${repo}/issues/${issueNumber}`,
        {
            headers: getHeaders(),
        }
    );

    return handleResponse(response);
}

export async function fetchOpenIssues(owner: string, repo: string) {
    const response = await fetchWithTimeout(
        `${GITHUB_API_BASE}/repos/${owner}/${repo}/issues?state=open&per_page=20`,
        {
            headers: getHeaders(),
        }
    );

    return handleResponse(response);
}

export async function createPullRequest(
    owner: string,
    repo: string,
    title: string,
    body: string,
    head: string,
    base: string
) {
    if (!process.env.GITHUB_TOKEN) {
        throw new Error("GitHub token is required to create a pull request");
    }

    const response = await fetchWithTimeout(
        `${GITHUB_API_BASE}/repos/${owner}/${repo}/pulls`,
        {
            method: "POST",
            headers: getHeaders(),
            body: JSON.stringify({
                title,
                body,
                head,
                base,
            }),
        }
    );

    return handleResponse(response);
}

export async function addPullRequestReview(
    owner: string,
    repo: string,
    pullNumber: number,
    body: string,
    event: "COMMENT" | "APPROVE" | "REQUEST_CHANGES"
) {
    const response = await fetchWithTimeout(
        `${GITHUB_API_BASE}/repos/${owner}/${repo}/pulls/${pullNumber}/reviews`,
        {
            method: "POST",
            headers: getHeaders(),
            body: JSON.stringify({
                body,
                event,
            }),
        }
    );

    return handleResponse(response);
}

export type GetFailedCiDetailsOptions = {
    branch?: string;
    runId?: number;
    jobId?: number;
};

/** @deprecated Use GetFailedCiDetailsOptions */
export type GetFailedLogsOptions = GetFailedCiDetailsOptions;

export type FailedJobSummary = {
    id: number;
    name: string;
    conclusion: string | null;
    started_at: string | null;
    completed_at: string | null;
};

export type FailedCiContext = {
    logsZip: ArrayBuffer;
    branch: string;
    branchTipSha: string;
    runHeadSha: string;
    stale: boolean;
    runId: number;
    runUpdatedAt: string;
    workflowName: string;
    runHtmlUrl: string;
    failedJobs: FailedJobSummary[];
    selectedJobId: number;
    selectedJobName: string;
};

/** @deprecated Use FailedCiContext */
export type FailedLogsPayload = FailedCiContext;

async function fetchBranchTipSha(
    owner: string,
    repo: string,
    branch: string,
    headers: Record<string, string>
): Promise<string | null> {
    const commitsRes = await fetchWithTimeout(
        `${GITHUB_API_BASE}/repos/${owner}/${repo}/commits?sha=${encodeURIComponent(
            branch
        )}&per_page=1`,
        { headers }
    );
    const commits = await handleResponse(commitsRes);
    return commits[0]?.sha ?? null;
}

async function listWorkflowJobs(
    jobsUrl: string,
    headers: Record<string, string>
): Promise<any[]> {
    const pageSize = 100;
    let page = 1;
    const all: any[] = [];
    let totalCount: number | undefined;

    for (;;) {
        const data = await handleResponse(
            await fetchWithTimeout(
                `${jobsUrl}?per_page=${pageSize}&page=${page}`,
                { headers }
            )
        );
        const batch = data.jobs ?? [];
        totalCount = data.total_count ?? totalCount;
        all.push(...batch);
        if (batch.length < pageSize) {
            break;
        }
        if (totalCount != null && all.length >= totalCount) {
            break;
        }
        page += 1;
        if (page > 5) {
            break;
        }
    }

    return all;
}

export async function getFailedCiDetails(
    owner: string,
    repo: string,
    options?: GetFailedCiDetailsOptions
): Promise<FailedCiContext | null> {
    if (!process.env.GITHUB_TOKEN) {
        throw new Error("GitHub token is required");
    }

    const headers = getHeaders();

    const repoJson = await handleResponse(
        await fetchWithTimeout(
            `${GITHUB_API_BASE}/repos/${owner}/${repo}`,
            { headers }
        )
    );

    let failedRun: any;
    let branch: string;

    if (options?.runId != null) {
        const runRes = await fetchWithTimeout(
            `${GITHUB_API_BASE}/repos/${owner}/${repo}/actions/runs/${options.runId}`,
            { headers }
        );
        failedRun = await handleResponse(runRes);
        branch =
            options.branch ??
            failedRun.head_branch ??
            repoJson.default_branch;
    } else {
        branch = options?.branch ?? repoJson.default_branch;
        if (!branch) {
            throw new Error("Could not determine default branch for repository");
        }

        const runsRes = await fetchWithTimeout(
            `${GITHUB_API_BASE}/repos/${owner}/${repo}/actions/runs?branch=${encodeURIComponent(
                branch
            )}&per_page=30`,
            { headers }
        );

        const runsData = await handleResponse(runsRes);
        const runs: any[] = runsData.workflow_runs ?? [];

        const failedRuns = runs.filter((r) => r.conclusion === "failure");
        failedRun = failedRuns.sort(
            (a, b) =>
                new Date(b.updated_at ?? b.created_at).getTime() -
                new Date(a.updated_at ?? a.created_at).getTime()
        )[0];

        if (!failedRun) {
            return null;
        }
    }

    if (!branch) {
        throw new Error("Could not determine branch for workflow run");
    }

    const branchTipSha = await fetchBranchTipSha(owner, repo, branch, headers);
    if (!branchTipSha) {
        return null;
    }

    const runHeadSha: string = failedRun.head_sha ?? "";
    const stale = runHeadSha !== branchTipSha;

    const jobs = await listWorkflowJobs(failedRun.jobs_url, headers);

    const failedJobs: FailedJobSummary[] = jobs
        .filter((j: any) => j.conclusion === "failure")
        .map((j: any) => ({
            id: j.id,
            name: j.name,
            conclusion: j.conclusion ?? null,
            started_at: j.started_at ?? null,
            completed_at: j.completed_at ?? null,
        }))
        .sort(
            (a, b) =>
                new Date(b.completed_at ?? 0).getTime() -
                new Date(a.completed_at ?? 0).getTime()
        );

    if (failedJobs.length === 0) {
        return null;
    }

    let selectedJob: any;
    if (options?.jobId != null) {
        selectedJob = jobs.find((j: any) => j.id === options.jobId);
        if (!selectedJob) {
            throw new Error(
                `Job ${options.jobId} not found in workflow run ${failedRun.id}.`
            );
        }
        if (selectedJob.conclusion !== "failure") {
            throw new Error(
                `Job ${options.jobId} is not failed (conclusion=${selectedJob.conclusion}).`
            );
        }
    } else {
        selectedJob = jobs.find((j: any) => j.id === failedJobs[0].id);
        if (!selectedJob) {
            return null;
        }
    }

    const logsRes = await fetchWithTimeout(selectedJob.logs_url, {
        headers,
    });

    if (!logsRes.ok) {
        throw new Error(
            `GitHub API error ${logsRes.status} fetching job logs`
        );
    }

    const logsZip = await logsRes.arrayBuffer();

    return {
        logsZip,
        branch,
        branchTipSha,
        runHeadSha,
        stale,
        runId: failedRun.id,
        runUpdatedAt: String(
            failedRun.updated_at ?? failedRun.created_at ?? ""
        ),
        workflowName: String(failedRun.name ?? ""),
        runHtmlUrl: String(failedRun.html_url ?? ""),
        failedJobs,
        selectedJobId: selectedJob.id,
        selectedJobName: String(selectedJob.name ?? ""),
    };
}

export async function getFailedLogs(
    owner: string,
    repo: string,
    options?: GetFailedCiDetailsOptions
): Promise<FailedCiContext | null> {
    return getFailedCiDetails(owner, repo, options);
}

export function analyzeCIError(log: string) {
    const lines = log.split("\n");

    const result: any = {
        type: "unknown",
        errors: [],
    };

    for (const line of lines) {

        // ❗ TypeScript error
        if (line.includes("TS")) {
            result.type = "typescript_error";

            const match = line.match(/(TS\d+): (.*)/);
            if (match) {
                result.errors.push({
                    code: match[1],
                    message: match[2],
                });
            }
        }

        // ❗ Jest / test failure
        if (line.includes("Expected") && line.includes("received")) {
            result.type = "test_error";

            const match = line.match(/Expected (.*) but received (.*)/);
            if (match) {
                result.errors.push({
                    expected: match[1],
                    received: match[2],
                });
            }
        }

        // ❗ generic failure
        if (line.toLowerCase().includes("cannot find module")) {
            result.type = "module_error";

            result.errors.push({
                message: line.trim(),
            });
        }
    }

    return result;
}