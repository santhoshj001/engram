import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import { mkdirSync, rmSync, writeFileSync, copyFileSync, symlinkSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { tmpdir } from "os";

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURES = join(__dirname, "..", "fixtures");

// Set up isolated DB before importing modules
const TEST_DIR = join(tmpdir(), `engram-test-idx-${Date.now()}-${Math.random().toString(36).slice(2)}`);
mkdirSync(TEST_DIR, { recursive: true });
process.env.ENGRAM_DIR = TEST_DIR;

// We need to mock execFile (claude -p) and the embedder before importing indexer
vi.mock("child_process", () => ({
  execFile: vi.fn((file, args, opts, cb) =>
    cb(null, JSON.stringify({
      title: "Redis Caching Setup",
      summary: "Discussed setting up Redis caching for an Express app with connection pooling.",
      tags: ["redis", "caching", "express"],
    }))
  ),
}));

// Mock @huggingface/transformers to avoid 200MB model download
vi.mock("@huggingface/transformers", () => ({
  pipeline: vi.fn(async () => {
    // Return a fake embedder function
    return async (text, opts) => ({
      data: new Float32Array(768).fill(0.1),
    });
  }),
}));

// Note: runIndexAll is the exported alias for indexAll
const { indexSession, runIndexAll } = await import("../../scripts/indexer.js");
const { isIndexed, getDB } = await import("../../scripts/db.js");
const { execFile } = await import("child_process");

afterAll(() => {
  try {
    getDB().close();
  } catch { /* ignore */ }
  rmSync(TEST_DIR, { recursive: true, force: true });
});

describe("indexSession", () => {
  it("parses fixture, writes to real DB, session appears in isIndexed", async () => {
    const sessionId = "integration-test-1";
    const transcriptPath = join(FIXTURES, "sample-transcript.jsonl");

    await indexSession(sessionId, transcriptPath, "/test/project", { force: true });

    expect(isIndexed(sessionId)).toBe(true);

    // Verify session metadata was written correctly
    const db = getDB();
    const row = db.prepare("SELECT title, cwd, turn_count FROM sessions WHERE id = ?").get(sessionId);
    expect(row.title).toBe("Redis Caching Setup");
    expect(row.cwd).toBe("/test/project");
    expect(row.turn_count).toBeGreaterThan(0);
  });

  it("re-indexes with force: true without error", async () => {
    const sessionId = "integration-test-1";
    const transcriptPath = join(FIXTURES, "sample-transcript.jsonl");

    // Should not throw on re-index
    await indexSession(sessionId, transcriptPath, "/test/project", { force: true });
    expect(isIndexed(sessionId)).toBe(true);
  });

  it("skips gracefully with empty/missing transcript", async () => {
    const emptyFile = join(TEST_DIR, "empty.jsonl");
    writeFileSync(emptyFile, "");

    await indexSession("empty-session", emptyFile, "/test", { force: true });
    expect(isIndexed("empty-session")).toBe(false);
  });

  it("skips gracefully with nonexistent transcript", async () => {
    await indexSession("missing-session", "/nonexistent/path.jsonl", "/test", { force: true });
    expect(isIndexed("missing-session")).toBe(false);
  });

  it("skips already-indexed session when force is false", async () => {
    const sessionId = "skip-test";
    const transcriptPath = join(FIXTURES, "sample-transcript.jsonl");

    // First index
    await indexSession(sessionId, transcriptPath, "/test", { force: true });
    expect(isIndexed(sessionId)).toBe(true);

    // Second call without force — should skip (no error)
    const logSpy = vi.spyOn(console, "log");
    await indexSession(sessionId, transcriptPath, "/test", { force: false });
    const output = logSpy.mock.calls.map(c => c[0]).join("\n");
    expect(output).toContain("Already indexed");
    logSpy.mockRestore();
  });
});

describe("indexAll (runIndexAll)", () => {
  let fakeProjectsDir;

  beforeAll(() => {
    // Create a fake projects directory structure
    fakeProjectsDir = join(TEST_DIR, "projects");
    const proj1 = join(fakeProjectsDir, "test-project");
    const proj2 = join(fakeProjectsDir, "another-project");
    mkdirSync(proj1, { recursive: true });
    mkdirSync(proj2, { recursive: true });

    // Project 1: has sessions-index.json + 1 transcript
    copyFileSync(
      join(FIXTURES, "sample-transcript.jsonl"),
      join(proj1, "bulk-session-1.jsonl")
    );
    writeFileSync(
      join(proj1, "sessions-index.json"),
      JSON.stringify({ cwd: "/Users/test/bulk-project" })
    );

    // Project 2: no sessions-index.json + 1 transcript (tests fallback cwd)
    copyFileSync(
      join(FIXTURES, "sample-transcript.jsonl"),
      join(proj2, "bulk-session-2.jsonl")
    );
  });

  it("indexes all sessions from a projects directory", async () => {
    await runIndexAll({ all: true, projectsDir: fakeProjectsDir });

    expect(isIndexed("bulk-session-1")).toBe(true);
    expect(isIndexed("bulk-session-2")).toBe(true);

    // Verify cwd was resolved from sessions-index.json for project 1
    const db = getDB();
    const row1 = db.prepare("SELECT cwd FROM sessions WHERE id = ?").get("bulk-session-1");
    expect(row1.cwd).toBe("/Users/test/bulk-project");

    // Project 2 should use dir name as fallback cwd
    const row2 = db.prepare("SELECT cwd FROM sessions WHERE id = ?").get("bulk-session-2");
    expect(row2.cwd).toBe("another-project");
  });

  it("skips already-indexed sessions on second run", async () => {
    const logSpy = vi.spyOn(console, "log");
    await runIndexAll({ all: true, projectsDir: fakeProjectsDir });
    const output = logSpy.mock.calls.map(c => c[0]).join("\n");
    expect(output).toContain("skipped");
    logSpy.mockRestore();
  });

  it("respects 30-day filter when all=false", async () => {
    // Create an old transcript (set mtime to 60 days ago)
    const proj3 = join(fakeProjectsDir, "old-project");
    mkdirSync(proj3, { recursive: true });
    const oldPath = join(proj3, "old-session.jsonl");
    copyFileSync(join(FIXTURES, "sample-transcript.jsonl"), oldPath);

    // Set mtime to 60 days ago
    const sixtyDaysAgo = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);
    const { utimesSync } = await import("fs");
    utimesSync(oldPath, sixtyDaysAgo, sixtyDaysAgo);

    await runIndexAll({ all: false, projectsDir: fakeProjectsDir });
    expect(isIndexed("old-session")).toBe(false);
  });

  it("handles missing projects directory gracefully", async () => {
    const logSpy = vi.spyOn(console, "log");
    await runIndexAll({ all: true, projectsDir: "/nonexistent/path" });
    const output = logSpy.mock.calls.map(c => c[0]).join("\n");
    expect(output).toContain("No ~/.claude/projects directory found");
    logSpy.mockRestore();
  });

  it("skips dangling symlinks in projects directory without crashing", async () => {
    // Create a dangling symlink inside the projects dir
    const danglingPath = join(fakeProjectsDir, "dangling-symlink");
    symlinkSync("/nonexistent/target/that/does/not/exist", danglingPath);

    try {
      // Should complete without throwing even with the broken symlink present
      await runIndexAll({ all: true, projectsDir: fakeProjectsDir });
    } finally {
      rmSync(danglingPath, { force: true });
    }
  });
});

describe("generateSummary fallback", () => {
  it("returns first-line title when execFile throws", async () => {
    // Make execFile call back with an error for this test
    execFile.mockImplementationOnce((file, args, opts, cb) => {
      cb(new Error("claude not found"), "", "");
    });

    const sessionId = "fallback-test";
    const transcriptPath = join(FIXTURES, "sample-transcript.jsonl");

    await indexSession(sessionId, transcriptPath, "/test", { force: true });
    expect(isIndexed(sessionId)).toBe(true);

    // The fallback title should be derived from the first user message
    const db = getDB();
    const row = db.prepare("SELECT title FROM sessions WHERE id = ?").get(sessionId);
    expect(row.title).toContain("Redis caching");
  });
});
