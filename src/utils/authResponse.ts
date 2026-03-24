import { errorResponse } from "./response.js";

export function unauthorizedToolResponse(
    toolName: string,
    reason = "You are not authorized to execute this tool"
) {
    return errorResponse(reason, {
        tool: toolName,
        authorization: "denied",
    });
}

export function serverWriteConfigMissingResponse(toolName: string) {
    return errorResponse("Server is not configured for write operations", {
        tool: toolName,
        authorization: "disabled",
    });
}