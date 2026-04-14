import { z } from "zod";
import { addPullRequestReview } from "../../services/github.js";
import {
    successResponse,
    errorResponse,
    dryRunResponse,
} from "../../utils/response.js";
import { auditLog } from "../../utils/audit.js";

export const addPullRequestReviewConfig = {
    name: "github_add_pull_request_review",
    type: "write",
    definition: {
        title: "GitHub Add Pull Request Review",
        description:
            "Submit a review on a GitHub pull request. Supports approving, requesting changes, or leaving a comment.",
        inputSchema: z.object({
            owner: z.string(),
            repo: z.string(),
            pullNumber: z.number().int().positive(),
            body: z.string().min(1),
            event: z.enum(["COMMENT", "APPROVE", "REQUEST_CHANGES"]),
            approved: z.boolean().optional(),
        }),
    },
};

export async function addPullRequestReviewHandler({
    owner,
    repo,
    pullNumber,
    body,
    event,
    approved,
}: {
    owner: string;
    repo: string;
    pullNumber: number;
    body: string;
    event: "COMMENT" | "APPROVE" | "REQUEST_CHANGES";
    approved?: boolean;
}) {
    try {
        const dryRunMode = process.env.WRITE_TOOLS_DRY_RUN !== "false";

        const plannedAction = {
            owner,
            repo,
            pullNumber,
            body,
            event,
        };

        if (dryRunMode || approved !== true) {
            auditLog({
                tool: "github_add_pull_request_review",
                status: "success",
                details: {
                    phase: "dry-run",
                    owner,
                    repo,
                    pullNumber,
                    event,
                },
            });

            return dryRunResponse(
                "github_add_pull_request_review",
                plannedAction,
                {
                    operationType: "write",
                    requiresApproval: true,
                }
            );
        }

        const review = await addPullRequestReview(
            owner,
            repo,
            pullNumber,
            body,
            event
        );

        const result = {
            id: review.id,
            state: review.state,
            body: review.body,
            pullNumber,
            url: review.html_url,
        };

        auditLog({
            tool: "github_add_pull_request_review",
            status: "success",
            details: {
                phase: "executed",
                owner,
                repo,
                pullNumber,
                event,
            },
        });

        return successResponse(result, {
            operationType: "write",
            executed: true,
        });
    } catch (error) {
        const message =
            error instanceof Error
                ? error.message
                : "Unknown add PR review error";

        auditLog({
            tool: "github_add_pull_request_review",
            status: "error",
            details: {
                owner,
                repo,
                pullNumber,
                event,
                message,
            },
        });

        return errorResponse(message, {
            operationType: "write",
        });
    }
}