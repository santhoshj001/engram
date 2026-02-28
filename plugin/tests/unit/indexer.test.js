import { describe, it, expect, vi } from "vitest";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { mkdirSync, writeFileSync, rmSync } from "fs";
import { tmpdir } from "os";
import { parseTranscript, buildDigest, resolveCwd } from "../../scripts/indexer.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURES = join(__dirname, "..", "fixtures");

describe("parseTranscript", () => {
  it("parses valid JSONL and returns turns", () => {
    const turns = parseTranscript(join(FIXTURES, "sample-transcript.jsonl"));
    expect(turns).not.toBeNull();
    expect(turns.length).toBeGreaterThan(0);
    // All turns should have role and content
    for (const t of turns) {
      expect(t).toHaveProperty("role");
      expect(t).toHaveProperty("content");
      expect(t.content.length).toBeGreaterThan(0);
    }
  });

  it("returns null for missing file", () => {
    expect(parseTranscript("/nonexistent/path.jsonl")).toBeNull();
  });

  it("skips malformed lines", () => {
    const tmp = join(tmpdir(), `engram-test-malformed-${Date.now()}.jsonl`);
    writeFileSync(tmp, 'not json\n{"type":"user","message":{"content":"hello"}}\n');
    const turns = parseTranscript(tmp);
    expect(turns).toHaveLength(1);
    expect(turns[0].content).toBe("hello");
    rmSync(tmp);
  });

  it("skips tool_use events, keeps text from mixed content", () => {
    const turns = parseTranscript(join(FIXTURES, "sample-transcript.jsonl"));
    // No turn content should contain tool_use artifacts
    for (const t of turns) {
      expect(t.content).not.toContain("tool_use");
      expect(t.content).not.toContain("Read");
    }
  });

  it("extracts string content from user messages", () => {
    const turns = parseTranscript(join(FIXTURES, "sample-transcript.jsonl"));
    const userTurns = turns.filter(t => t.role === "user");
    expect(userTurns[0].content).toBe("How do I set up Redis caching for my Express app?");
  });

  it("extracts array content (multiple text blocks) from user messages", () => {
    const turns = parseTranscript(join(FIXTURES, "sample-transcript.jsonl"));
    const userTurns = turns.filter(t => t.role === "user");
    // Second user message has array content with two text blocks
    expect(userTurns[1].content).toContain("connection pooling");
    expect(userTurns[1].content).toContain("TTL settings");
  });

  it("handles assistant string content (non-array)", () => {
    const turns = parseTranscript(join(FIXTURES, "sample-transcript.jsonl"));
    const assistantTurns = turns.filter(t => t.role === "assistant");
    const last = assistantTurns[assistantTurns.length - 1];
    expect(last.content).toContain("try-catch");
  });
});

describe("buildDigest", () => {
  it("takes first 4 user + last 2 assistant turns", () => {
    const turns = parseTranscript(join(FIXTURES, "sample-transcript.jsonl"));
    const digest = buildDigest(turns);
    expect(digest).toContain("User:");
    expect(digest).toContain("Assistant:");
    // Should have user content
    expect(digest).toContain("Redis caching");
  });

  it("truncates individual turns at 300 chars", () => {
    const longContent = "A".repeat(500);
    const turns = [
      { role: "user", content: longContent },
      { role: "assistant", content: longContent },
    ];
    const digest = buildDigest(turns);
    // Each "User: " or "Assistant: " prefix + 300 chars
    const lines = digest.split("\n\n");
    for (const line of lines) {
      const contentPart = line.replace(/^(User|Assistant): /, "");
      expect(contentPart.length).toBeLessThanOrEqual(300);
    }
  });

  it("caps total digest at 2000 chars", () => {
    const turns = Array.from({ length: 20 }, (_, i) => ({
      role: i % 2 === 0 ? "user" : "assistant",
      content: "X".repeat(300),
    }));
    const digest = buildDigest(turns);
    expect(digest.length).toBeLessThanOrEqual(2000);
  });
});

describe("resolveCwd", () => {
  it("reads cwd from sessions-index.json", () => {
    const result = resolveCwd(FIXTURES, ".");
    // Our fixture has sessions-index.json at fixtures root
    // But resolveCwd expects projectsDir/projectDir/sessions-index.json
    // So let's test with a temp setup
    const tmp = join(tmpdir(), `engram-test-cwd-${Date.now()}`);
    const projDir = "my-project";
    mkdirSync(join(tmp, projDir), { recursive: true });
    writeFileSync(
      join(tmp, projDir, "sessions-index.json"),
      JSON.stringify({ cwd: "/Users/test/my-project" })
    );
    expect(resolveCwd(tmp, projDir)).toBe("/Users/test/my-project");
    rmSync(tmp, { recursive: true });
  });

  it("returns dir name when sessions-index.json is missing", () => {
    const tmp = join(tmpdir(), `engram-test-nocwd-${Date.now()}`);
    const projDir = "some-project";
    mkdirSync(join(tmp, projDir), { recursive: true });
    expect(resolveCwd(tmp, projDir)).toBe("some-project");
    rmSync(tmp, { recursive: true });
  });

  it("returns dir name when sessions-index.json is malformed", () => {
    const tmp = join(tmpdir(), `engram-test-badcwd-${Date.now()}`);
    const projDir = "bad-project";
    mkdirSync(join(tmp, projDir), { recursive: true });
    writeFileSync(join(tmp, projDir, "sessions-index.json"), "not json");
    expect(resolveCwd(tmp, projDir)).toBe("bad-project");
    rmSync(tmp, { recursive: true });
  });
});

// onProgress callback tests are in indexer-progress.test.js
// (requires module-level vi.mock hoisting — incompatible with this file's imports)
