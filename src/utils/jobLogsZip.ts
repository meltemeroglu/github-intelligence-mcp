import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

function extractZipToDir(zipPath: string, extractDir: string): void {
    const unzip = spawnSync("unzip", ["-q", "-o", zipPath, "-d", extractDir], {
        encoding: "utf8",
    });
    if (unzip.status === 0) {
        return;
    }

    const missingUnzip =
        unzip.error && (unzip.error as NodeJS.ErrnoException).code === "ENOENT";

    if (missingUnzip) {
        const tar = spawnSync("tar", ["-xf", zipPath, "-C", extractDir], {
            encoding: "utf8",
        });
        if (tar.status === 0) {
            return;
        }
        throw new Error(
            "Job log ZIP extraction needs the system `unzip` or `tar` command (Info-ZIP unzip on macOS/Linux, or Windows 10+ tar)."
        );
    }

    throw new Error(
        unzip.stderr?.trim() ||
            unzip.stdout?.trim() ||
            `unzip exited with code ${unzip.status}`
    );
}

function collectFiles(
    currentDir: string,
    rootDir: string,
    acc: { rel: string; abs: string }[] = []
): { rel: string; abs: string }[] {
    for (const ent of fs.readdirSync(currentDir, { withFileTypes: true })) {
        const abs = path.join(currentDir, ent.name);
        if (ent.isDirectory()) {
            collectFiles(abs, rootDir, acc);
        } else if (ent.isFile()) {
            acc.push({
                rel: path.relative(rootDir, abs).split(path.sep).join("/"),
                abs,
            });
        }
    }
    return acc;
}

/**
 * GitHub Actions job logs are a ZIP of text files. Merge them in path order for analysis.
 * Uses the system `unzip` command (or `tar -xf` as fallback) — no extra npm packages.
 */
export function githubJobLogsZipToText(zipBuffer: ArrayBuffer): string {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "gh-job-logs-"));
    const zipPath = path.join(tmp, "logs.zip");
    const extractDir = path.join(tmp, "out");

    try {
        fs.mkdirSync(extractDir, { recursive: true });
        fs.writeFileSync(zipPath, Buffer.from(zipBuffer));
        extractZipToDir(zipPath, extractDir);

        const files = collectFiles(extractDir, extractDir).filter(
            (f) => !f.rel.startsWith("__MACOSX/")
        );
        files.sort((a, b) => a.rel.localeCompare(b.rel));

        const chunks: string[] = [];
        for (const { rel, abs } of files) {
            const buf = fs.readFileSync(abs);
            if (buf.length === 0) {
                continue;
            }
            chunks.push(`\n\n--- ${rel} ---\n\n`);
            chunks.push(buf.toString("utf8"));
        }
        return chunks.join("");
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
}
