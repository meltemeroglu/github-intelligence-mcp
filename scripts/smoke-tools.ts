/**
 * MCP olmadan handler’ları doğrudan çağırır (GitHub token + kod yolu testi).
 * Kullanım (repo kökünden):
 *   npm run smoke
 *   SMOKE_OWNER=benim-org SMOKE_REPO=benim-repo npm run smoke
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
dotenv.config({ path: path.join(root, ".env") });

import { getRepoInfoHandler } from "../src/tools/read/getRepoInfo.js";
import { getFailedCiAnalysisHandler } from "../src/tools/read/getFailedCiAnalysis.js";

const owner = process.env.SMOKE_OWNER ?? "octocat";
const repo = process.env.SMOKE_REPO ?? "Hello-World";

console.log("--- github_get_repository ---\n");
const repoResult = await getRepoInfoHandler({ owner, repo });
console.log(repoResult.content[0]?.text ?? repoResult);

console.log("\n--- github_get_failed_ci_analysis ---\n");
const ciResult = await getFailedCiAnalysisHandler({ owner, repo });
console.log(ciResult.content[0]?.text ?? ciResult);

console.log(
    "\n(smoke bitti: ilk tool repo bilgisi, ikincisi CI — found:false da normaldir.)"
);
