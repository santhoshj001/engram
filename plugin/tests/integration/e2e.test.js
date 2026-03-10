import { describe, it, expect, vi, afterAll } from "vitest";
import { mkdirSync, rmSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { tmpdir } from "os";

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURES = join(__dirname, "..", "fixtures");

// Isolated DB
const TEST_DIR = join(tmpdir(), `engram-test-e2e-${Date.now()}-${Math.random().toString(36).slice(2)}`);
mkdirSync(TEST_DIR, { recursive: true });
process.env.ENGRAM_DIR = TEST_DIR;

// Mock claude -p
vi.mock("child_process", () => ({
  execFile: vi.fn((file, args, opts, cb) =>
    cb(null, JSON.stringify({
      title: "Redis Caching Setup",
      summary: "Setting up Redis caching for Express with connection pooling and TTL.",
      tags: ["redis", "caching", "express"],
    }))
  ),
}));

// Mock embedder — return a deterministic embedding based on input text
let embedCallCount = 0;
vi.mock("@huggingface/transformers", () => ({
  pipeline: vi.fn(async () => {
    return async (text, opts) => {
      embedCallCount++;
      // Create a deterministic embedding from text hash
      const arr = new Float32Array(768);
      let hash = 0;
      for (let i = 0; i < text.length; i++) {
        hash = ((hash << 5) - hash + text.charCodeAt(i)) | 0;
      }
      for (let i = 0; i < 768; i++) {
        arr[i] = Math.sin(hash + i) * 0.5;
      }
      return { data: arr };
    };
  }),
}));

const { indexSession } = await import("../../scripts/indexer.js");
const { searchSessions, getDB } = await import("../../scripts/db.js");

afterAll(() => {
  try {
    getDB().close();
  } catch { /* ignore */ }
  rmSync(TEST_DIR, { recursive: true, force: true });
});

describe("end-to-end: index → search", () => {
  it("indexes a session then finds it via search", async () => {
    const transcriptPath = join(FIXTURES, "sample-transcript.jsonl");
    await indexSession("e2e-session-1", transcriptPath, "/test/project", { force: true });

    // Search with the same embedding the indexer would have generated
    // We use a related text to generate query embedding
    const { pipeline } = await import("@huggingface/transformers");
    const embedder = await pipeline();
    const queryResult = await embedder("Redis Caching Setup. Setting up Redis caching for Express with connection pooling and TTL. redis caching express");
    const queryEmb = Array.from(queryResult.data);

    const results = searchSessions(queryEmb, 5);
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].title).toBe("Redis Caching Setup");
  });

  it("re-index does not duplicate (still returns 1 result for same session)", async () => {
    const transcriptPath = join(FIXTURES, "sample-transcript.jsonl");
    // Index the same session again with force
    await indexSession("e2e-session-1", transcriptPath, "/test/project", { force: true });

    const db = getDB();
    const count = db.prepare("SELECT COUNT(*) as c FROM sessions WHERE id = ?").get("e2e-session-1");
    expect(count.c).toBe(1);

    // vec_sessions should also have exactly 1 row for this session
    const vecCount = db.prepare("SELECT COUNT(*) as c FROM vec_sessions WHERE session_id = ?").get("e2e-session-1");
    expect(vecCount.c).toBe(1);
  });
});
