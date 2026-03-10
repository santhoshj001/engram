// Unit tests for onProgress callback behavior in indexer.js.
// Isolated in a separate file because vi.mock must be at module top-level
// to be hoisted before the import of indexer.js.

import { describe, it, expect, vi } from "vitest";
import { join } from "path";
import { mkdirSync, writeFileSync, rmSync } from "fs";
import { tmpdir } from "os";

// Hoist mocks before any module import so isIndexed is mocked from the start.
vi.mock("../../scripts/db.js", () => ({
  isIndexed: vi.fn(() => true),
  insertSession: vi.fn(),
  insertEmbedding: vi.fn(),
}));

vi.mock("child_process", () => ({
  execFile: vi.fn((file, args, opts, cb) =>
    cb(null, JSON.stringify({
      title: "Test Session",
      summary: "A test session.",
      tags: ["test"],
    }))
  ),
}));

vi.mock("@huggingface/transformers", () => ({
  pipeline: vi.fn(async () => async (text, opts) => ({ data: new Float32Array(768).fill(0.1) })),
}));

const { indexSession, runIndexAll } = await import("../../scripts/indexer.js");
const { isIndexed } = await import("../../scripts/db.js");

describe("indexSession onProgress callback", () => {
  it("calls onProgress with 'skipped' event when session already indexed", async () => {
    isIndexed.mockReturnValue(true);

    const events = [];
    const onProgress = (event) => events.push(event);

    await indexSession("session-abc", "/tmp/fake.jsonl", "/proj", { force: false, onProgress });

    expect(events).toHaveLength(1);
    expect(events[0]).toEqual({ type: "skipped", id: "session-abc" });
  });

  it("does not call onProgress when no callback provided (uses console.log)", async () => {
    isIndexed.mockReturnValue(true);

    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    await indexSession("session-xyz", "/tmp/fake.jsonl", "/proj", { force: false });
    expect(logSpy.mock.calls.some(c => String(c[0]).includes("Already indexed"))).toBe(true);
    logSpy.mockRestore();
  });
});

describe("indexAll onProgress callback", () => {
  it("emits start and done events with correct shape", async () => {
    const tmp = join(tmpdir(), `engram-progress-test-${Date.now()}`);
    const projDir = "my-project";
    mkdirSync(join(tmp, projDir), { recursive: true });

    // Write a fake transcript
    const sessionId = "progress-session-001";
    writeFileSync(
      join(tmp, projDir, `${sessionId}.jsonl`),
      JSON.stringify({ type: "user", message: { content: "hello" } }) + "\n"
    );

    // isIndexed returns false so this session will be "indexed"
    isIndexed.mockReturnValue(false);

    const events = [];
    const onProgress = (event) => events.push(event);

    await runIndexAll({ all: true, projectsDir: tmp, onProgress });

    const types = events.map(e => e.type);
    expect(types).toContain("start");
    expect(types).toContain("done");

    const startEvent = events.find(e => e.type === "start");
    expect(startEvent).toHaveProperty("total", 1);

    const doneEvent = events.find(e => e.type === "done");
    expect(doneEvent).toHaveProperty("newCount");
    expect(doneEvent).toHaveProperty("skippedCount");
    expect(doneEvent).toHaveProperty("total", 1);
    expect(doneEvent.newCount + doneEvent.skippedCount).toBeLessThanOrEqual(1);

    rmSync(tmp, { recursive: true });
  });

  it("emits 'skipped' event when sessions are already indexed", async () => {
    const tmp = join(tmpdir(), `engram-skip-test-${Date.now()}`);
    const projDir = "skip-project";
    mkdirSync(join(tmp, projDir), { recursive: true });

    writeFileSync(
      join(tmp, projDir, "skip-session.jsonl"),
      JSON.stringify({ type: "user", message: { content: "hello" } }) + "\n"
    );

    // All sessions already indexed
    isIndexed.mockReturnValue(true);

    const events = [];
    const onProgress = (event) => events.push(event);

    await runIndexAll({ all: true, projectsDir: tmp, onProgress });

    const skippedEvents = events.filter(e => e.type === "skipped");
    expect(skippedEvents.length).toBe(1);
    expect(skippedEvents[0]).toHaveProperty("id", "skip-session");

    const doneEvent = events.find(e => e.type === "done");
    expect(doneEvent.skippedCount).toBe(1);
    expect(doneEvent.newCount).toBe(0);

    rmSync(tmp, { recursive: true });
  });

  it("uses console.log when no onProgress callback provided", async () => {
    const tmp = join(tmpdir(), `engram-noprog-test-${Date.now()}`);
    mkdirSync(tmp, { recursive: true });

    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    await runIndexAll({ all: true, projectsDir: tmp });

    // Should log "Found 0 sessions..."
    expect(logSpy.mock.calls.some(c => String(c[0]).includes("Found"))).toBe(true);
    logSpy.mockRestore();

    rmSync(tmp, { recursive: true });
  });
});
