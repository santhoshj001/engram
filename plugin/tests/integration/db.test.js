import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import { mkdirSync, rmSync, existsSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";

// Set ENGRAM_DIR before importing db.js so it uses our temp dir
const TEST_DIR = join(tmpdir(), `engram-test-db-${Date.now()}-${Math.random().toString(36).slice(2)}`);
mkdirSync(TEST_DIR, { recursive: true });
process.env.ENGRAM_DIR = TEST_DIR;

// Dynamic import after env is set — db.js reads ENGRAM_DIR at module load
const { getDB, isIndexed, insertSession, insertEmbedding, upsertSessionWithEmbedding, searchSessions, getStats } =
  await import("../../scripts/db.js");

const DIM = 768;

function randomEmbedding(seed = 0) {
  // Deterministic-ish pseudo-random embedding for reproducible tests
  const arr = new Array(DIM);
  for (let i = 0; i < DIM; i++) {
    arr[i] = Math.sin(seed * 1000 + i) * 0.5;
  }
  return arr;
}

afterAll(() => {
  try {
    const db = getDB();
    db.close();
  } catch { /* ignore */ }
  rmSync(TEST_DIR, { recursive: true, force: true });
});

describe("schema", () => {
  it("creates sessions and vec_sessions tables", () => {
    const db = getDB();
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type IN ('table','virtual table')")
      .all()
      .map(r => r.name);
    expect(tables).toContain("sessions");
    // sqlite-vec virtual tables show up differently — check via pragma or existence
    expect(() => db.prepare("SELECT * FROM vec_sessions LIMIT 0").run()).not.toThrow();
  });
});

describe("insertSession + isIndexed", () => {
  it("does not treat metadata-only rows as indexed", () => {
    insertSession({
      id: "test-session-1",
      cwd: "/test/project",
      title: "Test session",
      summary: "A test",
      tags: ["test"],
      turnCount: 5,
      transcriptPath: "/tmp/test.jsonl",
    });
    expect(isIndexed("test-session-1")).toBe(false);
  });

  it("returns true once a session has both metadata and an embedding", () => {
    insertSession({
      id: "test-session-1-with-vector",
      cwd: "/test/project",
      title: "Test session",
      summary: "A test",
      tags: ["test"],
      turnCount: 5,
      transcriptPath: "/tmp/test.jsonl",
    });
    insertEmbedding("test-session-1-with-vector", randomEmbedding(1));
    expect(isIndexed("test-session-1-with-vector")).toBe(true);
  });

  it("returns false for a session that doesn't exist", () => {
    expect(isIndexed("nonexistent-session")).toBe(false);
  });
});

describe("insertSession upsert", () => {
  it("second insert overwrites first (INSERT OR REPLACE)", () => {
    const id = "upsert-session";
    insertSession({
      id,
      cwd: "/v1",
      title: "Version 1",
      summary: "First",
      tags: [],
      turnCount: 1,
      transcriptPath: "/tmp/v1.jsonl",
    });
    insertSession({
      id,
      cwd: "/v2",
      title: "Version 2",
      summary: "Second",
      tags: ["updated"],
      turnCount: 2,
      transcriptPath: "/tmp/v2.jsonl",
    });
    const db = getDB();
    const row = db.prepare("SELECT title, cwd FROM sessions WHERE id = ?").get(id);
    expect(row.title).toBe("Version 2");
    expect(row.cwd).toBe("/v2");
  });
});

describe("searchSessions with empty index", () => {
  it("returns empty array (not crash) when no sessions are embedded", async () => {
    const emptyDir = join(tmpdir(), `engram-test-db-empty-${Date.now()}-${Math.random().toString(36).slice(2)}`);
    const originalDir = process.env.ENGRAM_DIR;

    mkdirSync(emptyDir, { recursive: true });
    try {
      vi.resetModules();
      process.env.ENGRAM_DIR = emptyDir;

      const { searchSessions: isolatedSearch, getDB: isolatedGetDB } = await import("../../scripts/db.js");
      const results = isolatedSearch(randomEmbedding(99), 5);
      expect(results).toEqual([]);

      isolatedGetDB().close();
    } finally {
      process.env.ENGRAM_DIR = originalDir;
      rmSync(emptyDir, { recursive: true, force: true });
      vi.resetModules();
    }
  });
});

describe("insertEmbedding", () => {
  it("stores a Float32Array embedding without error", () => {
    insertSession({
      id: "embed-session-1",
      cwd: "/test",
      title: "Embed test",
      summary: "Test",
      tags: [],
      turnCount: 1,
      transcriptPath: "/tmp/e1.jsonl",
    });
    expect(() => insertEmbedding("embed-session-1", randomEmbedding(1))).not.toThrow();
  });

  it("re-insert (delete+insert) works without duplicate error", () => {
    const id = "embed-session-1";
    expect(() => insertEmbedding(id, randomEmbedding(2))).not.toThrow();
    expect(() => insertEmbedding(id, randomEmbedding(3))).not.toThrow();
  });
});

describe("upsertSessionWithEmbedding", () => {
  it("rolls back the session row when embedding storage fails", () => {
    const id = "atomic-failure";
    expect(() => upsertSessionWithEmbedding({
      id,
      cwd: "/test",
      title: "Broken session",
      summary: "Should not persist",
      tags: [],
      turnCount: 1,
      transcriptPath: "/tmp/broken.jsonl",
      embedding: [0.1],
    })).toThrow();

    const db = getDB();
    const row = db.prepare("SELECT id FROM sessions WHERE id = ?").get(id);
    expect(row).toBeUndefined();
    expect(isIndexed(id)).toBe(false);
  });
});

describe("searchSessions", () => {
  beforeAll(() => {
    // Insert 3 sessions with distinct embeddings
    const sessions = [
      { id: "search-1", title: "Redis caching", seed: 10 },
      { id: "search-2", title: "PostgreSQL indexing", seed: 20 },
      { id: "search-3", title: "Docker deployment", seed: 30 },
    ];
    for (const s of sessions) {
      insertSession({
        id: s.id,
        cwd: "/test",
        title: s.title,
        summary: `Session about ${s.title}`,
        tags: [s.title.split(" ")[0].toLowerCase()],
        turnCount: 3,
        transcriptPath: `/tmp/${s.id}.jsonl`,
      });
      insertEmbedding(s.id, randomEmbedding(s.seed));
    }
  });

  it("returns results ordered by distance", () => {
    const queryEmb = randomEmbedding(10); // closest to search-1
    const results = searchSessions(queryEmb, 3);
    expect(results.length).toBe(3);
    expect(results[0].id).toBe("search-1");
    // Distances should be non-decreasing
    for (let i = 1; i < results.length; i++) {
      expect(results[i].distance).toBeGreaterThanOrEqual(results[i - 1].distance);
    }
  });

  it("works with k=? parameterized limit (catches LIMIT bug)", () => {
    const queryEmb = randomEmbedding(10);
    const results2 = searchSessions(queryEmb, 2);
    expect(results2.length).toBe(2);
    const results1 = searchSessions(queryEmb, 1);
    expect(results1.length).toBe(1);
  });

  it("widens the KNN window until it finds date-filtered matches", () => {
    const db = getDB();
    const afterTimestamp = Math.floor(Date.now() / 1000) + 3600;
    const oldTimestamp = afterTimestamp - 60;
    const recentTimestamp = afterTimestamp + 60;

    for (let i = 0; i < 6; i++) {
      const id = `dated-old-${i}`;
      const embedding = new Array(DIM).fill(0);
      embedding[0] = 0.01 * (i + 1);
      insertSession({
        id,
        cwd: "/test",
        title: `Old result ${i}`,
        summary: "Older but closer result",
        tags: ["old"],
        turnCount: 1,
        transcriptPath: `/tmp/${id}.jsonl`,
      });
      insertEmbedding(id, embedding);
      db.prepare("UPDATE sessions SET indexed_at = ? WHERE id = ?").run(oldTimestamp, id);
    }

    const recentEmbedding = new Array(DIM).fill(0);
    recentEmbedding[0] = 0.5;
    insertSession({
      id: "dated-recent",
      cwd: "/test",
      title: "Recent result",
      summary: "Recent but farther result",
      tags: ["recent"],
      turnCount: 1,
      transcriptPath: "/tmp/dated-recent.jsonl",
    });
    insertEmbedding("dated-recent", recentEmbedding);
    db.prepare("UPDATE sessions SET indexed_at = ? WHERE id = ?").run(recentTimestamp, "dated-recent");

    const queryEmb = new Array(DIM).fill(0);
    const results = searchSessions(queryEmb, 1, { afterTimestamp });
    expect(results).toHaveLength(1);
    expect(results[0].id).toBe("dated-recent");
  });

});

describe("getStats", () => {
  it("returns correct count and timestamp", () => {
    const stats = getStats();
    expect(stats.count).toBeGreaterThan(0);
    expect(stats.lastIndexed).toBeInstanceOf(Date);
  });
});

describe("mkdirSync is deferred to getDB(), not called at module import", () => {
  it("does not create ENGRAM_DIR at import time, only on first getDB() call", async () => {
    const deferDir = join(tmpdir(), `engram-defer-test-${Date.now()}`);
    const origDir = process.env.ENGRAM_DIR;

    try {
      vi.resetModules();
      process.env.ENGRAM_DIR = deferDir;

      // Import db.js — if mkdirSync were still at module load, deferDir would exist now
      await import("../../scripts/db.js");
      expect(existsSync(deferDir)).toBe(false); // NOT created yet

      // Call getDB() — this is when the directory should be created
      const { getDB: freshGetDB } = await import("../../scripts/db.js");
      freshGetDB();
      expect(existsSync(deferDir)).toBe(true); // NOW created

      try { freshGetDB().close(); } catch { /* ignore */ }
    } finally {
      rmSync(deferDir, { recursive: true, force: true });
      vi.resetModules();
      process.env.ENGRAM_DIR = origDir;
    }
  });
});
