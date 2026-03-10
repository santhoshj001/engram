// scripts/indexer.js
// Indexes a Claude Code session into Engram.
// Called by the SessionEnd hook with --session-id, --transcript, --cwd flags.
// Also supports --all flag to bulk-index existing sessions.

import { readFileSync, existsSync, readdirSync, statSync } from "fs";
import { join } from "path";
import { homedir } from "os";
import { execFile } from "child_process";
import { promisify } from "util";
import { isIndexed, insertSession, insertEmbedding } from "./db.js";
import { generateEmbedding } from "./embedder.js";

const execFileAsync = promisify(execFile);

// ─── JSONL Parser ────────────────────────────────────────────────────────────

/**
 * Parse a Claude Code JSONL transcript file.
 * Returns an array of { role, content } objects for substantive turns only.
 * Skips tool use, thinking blocks, system messages.
 */
/**
 * Extract plain text from a message content field.
 * Handles both string content and content-block arrays (Claude API format).
 * Skips non-text blocks (tool_use, tool_result, thinking, etc.).
 */
function extractTextContent(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content.filter(c => c.type === "text").map(c => c.text).join(" ");
  }
  return String(content);
}

function parseTranscript(transcriptPath) {
  if (!existsSync(transcriptPath)) return null;

  const lines = readFileSync(transcriptPath, "utf-8")
    .split("\n")
    .filter(Boolean);

  const turns = [];

  for (const line of lines) {
    let event;
    try {
      event = JSON.parse(line);
    } catch {
      continue;
    }

    // User messages
    if (event.type === "user" && event.message?.content) {
      const content = extractTextContent(event.message.content);
      if (content.trim()) {
        turns.push({ role: "user", content: content.trim() });
      }
    }

    // Assistant messages — text only, skip tool use
    if (event.type === "assistant" && event.message?.content) {
      const content = extractTextContent(event.message.content);
      if (content.trim()) {
        turns.push({ role: "assistant", content: content.trim() });
      }
    }
  }

  return turns;
}

/**
 * Build a digest of the session for summarisation.
 * Takes first 4 user messages + last 2 assistant responses.
 * Keeps it under ~2000 chars to manage API costs.
 */
function buildDigest(turns) {
  const userTurns = turns.filter(t => t.role === "user").slice(0, 4);
  const assistantTurns = turns.filter(t => t.role === "assistant").slice(-2);

  const digest = [
    ...userTurns.map(t => `User: ${t.content.slice(0, 300)}`),
    ...assistantTurns.map(t => `Assistant: ${t.content.slice(0, 300)}`),
  ].join("\n\n");

  return digest.slice(0, 2000);
}

// ─── Summariser (claude -p) ─────────────────────────────────────────────────

async function generateSummary(digest) {
  const prompt = `Given this Claude Code session transcript digest, respond ONLY with a JSON object (no markdown, no extra text):

${digest}

JSON format:
{
  "title": "1 short line describing the main topic",
  "summary": "2 sentences describing what was discussed and what was decided or built",
  "tags": ["tag1", "tag2", "tag3"]
}

Tags should be specific technologies, topics, or decisions (e.g. "redis", "caching", "architecture", "auth", "postgresql").`;

  try {
    const result = await execFileAsync("claude", ["-p", "--model", "haiku", prompt], {
      encoding: "utf-8",
      timeout: 30000
    });
    // promisify(execFile) resolves with { stdout, stderr } via the custom symbol on
    // the real execFile, but falls back to a plain string when the custom symbol is absent.
    const stdout = typeof result === "string" ? result : result.stdout;
    const cleaned = stdout.replace(/```json|```/g, "").trim();
    if (!cleaned.startsWith("{")) throw new Error("Response is not JSON");
    return JSON.parse(cleaned);
  } catch (err) {
    const msg = err.code === "ENOENT"
      ? "claude binary not found in PATH — install Claude Code and ensure it is on your PATH"
      : err.message;
    console.warn("[engram] Summarization failed, using fallback title:", msg);
    return {
      title: digest.split("\n")[0].replace("User: ", "").slice(0, 80),
      summary: digest.slice(0, 200),
      tags: []
    };
  }
}

// ─── Index a Single Session ──────────────────────────────────────────────────

async function indexSession(sessionId, transcriptPath, cwd, { force = false, onProgress = null } = {}) {
  if (!force && isIndexed(sessionId)) {
    if (onProgress) {
      onProgress({ type: "skipped", id: sessionId });
    } else {
      console.log(`[engram] Already indexed: ${sessionId}`);
    }
    return;
  }

  if (!onProgress) console.log(`[engram] Indexing: ${sessionId}`);

  const turns = parseTranscript(transcriptPath);
  if (!turns || turns.length === 0) {
    if (!onProgress) console.log(`[engram] No turns found in: ${transcriptPath}`);
    return;
  }

  const digest = buildDigest(turns);
  const { title, summary, tags } = await generateSummary(digest);
  const embeddingText = `${title}. ${summary} ${tags.join(" ")}`;
  const embedding = await generateEmbedding(embeddingText);

  insertSession({
    id: sessionId,
    cwd,
    title,
    summary,
    tags,
    turnCount: turns.filter(t => t.role === "user").length,
    transcriptPath
  });

  insertEmbedding(sessionId, embedding);

  if (onProgress) {
    onProgress({ type: "indexed", title, id: sessionId });
  } else {
    console.log(`[engram] Indexed: "${title}" (${sessionId})`);
  }
}

// ─── Bulk Index All Existing Sessions ────────────────────────────────────────

/**
 * Try to read the real CWD from sessions-index.json for a project directory.
 * Falls back to using the directory name as-is (with leading slash).
 */
function resolveCwd(projectsDir, projectDir) {
  // Prefer sessions-index.json which stores the real CWD written by Claude Code.
  const indexPath = join(projectsDir, projectDir, "sessions-index.json");
  if (existsSync(indexPath)) {
    try {
      const index = JSON.parse(readFileSync(indexPath, "utf-8"));
      if (index.cwd) return index.cwd;
    } catch {
      // fall through
    }
  }
  // The directory name encodes the path with '/' replaced by '-', but literal
  // hyphens in real paths are indistinguishable from path separators, so naive
  // decoding produces wrong results (e.g. /Users/my-name -> /Users/my/name).
  // Return the raw encoded name as a best-effort fallback.
  return projectDir;
}

async function indexAll({ all = false, projectsDir = null, onProgress = null } = {}) {
  projectsDir = projectsDir || join(homedir(), ".claude", "projects");
  if (!existsSync(projectsDir)) {
    if (!onProgress) console.log("[engram] No ~/.claude/projects directory found.");
    return;
  }

  const projectDirs = readdirSync(projectsDir)
    .filter(d => {
      try { return statSync(join(projectsDir, d)).isDirectory(); } catch { return false; }
    });

  // Default: last 30 days. --all: everything.
  const cutoff = all ? 0 : Date.now() - 30 * 24 * 60 * 60 * 1000;

  // Collect all sessions first for progress reporting
  const sessions = [];
  for (const projectDir of projectDirs) {
    const projectPath = join(projectsDir, projectDir);
    const files = readdirSync(projectPath).filter(f => f.endsWith(".jsonl"));
    const cwd = resolveCwd(projectsDir, projectDir);

    for (const file of files) {
      // Filter by file modification time
      const transcriptPath = join(projectPath, file);
      const mtime = statSync(transcriptPath).mtimeMs;
      if (mtime < cutoff) continue;

      const sessionId = file.replace(".jsonl", "");
      sessions.push({ sessionId, transcriptPath, cwd });
    }
  }

  const total = sessions.length;
  let newCount = 0;
  let skippedCount = 0;

  if (onProgress) {
    onProgress({ type: "start", total });
  } else {
    console.log(`[engram] Found ${total} sessions${all ? "" : " (last 30 days)"}. Indexing...`);
  }

  for (let i = 0; i < sessions.length; i++) {
    const { sessionId, transcriptPath, cwd } = sessions[i];
    if (isIndexed(sessionId)) {
      skippedCount++;
      if (onProgress) {
        onProgress({ type: "skipped", id: sessionId });
      }
      continue;
    }
    newCount++;
    if (!onProgress) {
      console.log(`[engram] Indexing ${newCount}/${total}... ${sessionId.slice(0, 8)}`);
    }
    try {
      await indexSession(sessionId, transcriptPath, cwd, { onProgress });
    } catch (err) {
      if (onProgress) {
        onProgress({ type: "error", id: sessionId, message: err.message });
      } else {
        console.error(`[engram] Error indexing ${sessionId}:`, err.message);
      }
    }
  }

  if (onProgress) {
    onProgress({ type: "done", newCount, skippedCount, total });
  } else {
    console.log(`[engram] Bulk index complete: ${newCount} new, ${skippedCount} skipped, ${total} total.`);
  }
}

// ─── Exports (used by bin/engram.js) ─────────────────────────────────────────

export { indexSession, indexAll as runIndexAll, parseTranscript, buildDigest, resolveCwd, generateSummary };

// ─── Entry Point (called directly by session-end.sh hook) ────────────────────

const _isDirectRun = process.argv[1]?.endsWith("indexer.js");
if (_isDirectRun) {
  const { parseArgs } = await import("util");
  const { values: args } = parseArgs({
    options: {
      "session-id": { type: "string" },
      "transcript": { type: "string" },
      "cwd": { type: "string", default: "" },
      "all": { type: "boolean", default: false },
    }
  });

  if (args["session-id"] && args["transcript"]) {
    // Hook-triggered: always force re-index (session may have been resumed)
    await indexSession(args["session-id"], args["transcript"], args["cwd"], { force: true });
  } else if (args.all) {
    await indexAll({ all: true });
  } else {
    console.error("[engram] Usage: indexer.js --session-id <id> --transcript <path> [--cwd <dir>]");
    console.error("         indexer.js --all");
    process.exit(1);
  }
}
