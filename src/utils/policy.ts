import type { ToolType } from "../tools/index.js";

export type ToolPolicyResult = {
    allowed: boolean;
    requiresApproval: boolean;
    dryRunOnly: boolean;
    reason: string;
    denialType?: "unauthorized" | "disabled" ;
};

export function canExecuteTool(
    toolName: string,
    toolType: ToolType,
    context?: {
        userRole?: string;
    }
): ToolPolicyResult {
    if (toolType === "read") {
        return {
            allowed: true,
            requiresApproval: false,
            dryRunOnly: false,
            reason: "Read tools are allowed by default",
        };
    }

    const writesEnabled = process.env.ENABLE_WRITE_TOOLS === "true";
    const approvalRequired = process.env.REQUIRE_WRITE_APPROVAL !== "false";
    const dryRunMode = process.env.WRITE_TOOLS_DRY_RUN !== "false";

    // 🚫 WRITE tamamen kapalı
    if (!writesEnabled) {
        return {
            allowed: false,
            requiresApproval: approvalRequired,
            dryRunOnly: true,
            reason: "Write tools are disabled by policy",
            denialType: "disabled",
        };
    }

    // 👤 USER ROLE CHECK
    const role = context?.userRole ?? process.env.MCP_USER_ROLE ?? "read_only";

    if (role !== "repo_writer" && role !== "admin") {
        return {
            allowed: false,
            requiresApproval: approvalRequired,
            dryRunOnly: true,
            reason: "You are not authorized to execute this tool",
            denialType: "unauthorized",
        };
    }

    return {
        allowed: true,
        requiresApproval: approvalRequired,
        dryRunOnly: dryRunMode,
        reason: dryRunMode
            ? "Write tools are allowed in dry-run mode only"
            : "Write tools are allowed",
    };
}