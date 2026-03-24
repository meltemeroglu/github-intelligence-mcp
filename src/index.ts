import "dotenv/config";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { registeredTools } from "./tools/index.js";
import { auditLog } from "./utils/audit.js";
import { canExecuteTool } from "./utils/policy.js";
import {
    unauthorizedToolResponse,
    serverWriteConfigMissingResponse,
} from "./utils/authResponse.js";

const server = new McpServer({
    name: "github-intelligence-mcp",
    version: "1.0.0",
});

for (const tool of registeredTools) {
    server.registerTool(tool.name, tool.definition, async (args) => {
        const userRole = process.env.MCP_USER_ROLE ?? "read_only";

        const policy = canExecuteTool(tool.name, tool.type, {
            userRole,
        });

        if (!policy.allowed) {
            auditLog({
                tool: tool.name,
                status: "error",
                details: {
                    phase: "authorization-denied",
                    toolType: tool.type,
                    userRole,
                    denialType: policy.denialType,
                    reason: policy.reason,
                },
            });

            if (policy.denialType === "disabled") {
                return serverWriteConfigMissingResponse(tool.name);
            }

            return unauthorizedToolResponse(tool.name, policy.reason);
        }

        return tool.handler(args);
    });
}

const transport = new StdioServerTransport();
await server.connect(transport);