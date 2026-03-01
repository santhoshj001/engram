import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Mock the heavy deps so runCLI doesn't load the real embedder/DB for recall/index
vi.mock("@huggingface/transformers", () => ({
  pipeline: vi.fn(async () => async () => ({ data: new Float32Array(768) })),
}));

vi.mock("child_process", () => ({
  execFileSync: vi.fn(() => JSON.stringify({ title: "T", summary: "S", tags: [] })),
}));

vi.mock("../../scripts/search.js", () => ({
  runSearch: vi.fn(),
}));

const { runCLI } = await import("../../bin/engram.js");
const { runSearch } = await import("../../scripts/search.js");

describe("runCLI", () => {
  let logSpy, errorSpy;

  beforeEach(() => {
    logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    logSpy.mockRestore();
    errorSpy.mockRestore();
  });

  it("prints help for unknown command", async () => {
    await runCLI(undefined, [], {});
    const output = logSpy.mock.calls.map(c => c[0]).join("\n");
    expect(output).toContain("engram — Memory for Claude Code");
    expect(output).toContain("recall");
  });

  it("prints help for explicit unknown command", async () => {
    await runCLI("foobar", [], {});
    const output = logSpy.mock.calls.map(c => c[0]).join("\n");
    expect(output).toContain("engram — Memory for Claude Code");
  });

  it("stats command outputs session count", async () => {
    await runCLI("stats", [], {});
    const output = logSpy.mock.calls.map(c => c[0]).join("\n");
    expect(output).toContain("Sessions indexed:");
    expect(output).toContain("Engram Index Stats");
  });

  it("recall without query exits with usage error", async () => {
    const exitSpy = vi.spyOn(process, "exit").mockImplementation(() => {
      throw new Error("process.exit");
    });
    await expect(runCLI("recall", [], { limit: "5" })).rejects.toThrow("process.exit");
    const output = errorSpy.mock.calls.map(c => c[0]).join("\n");
    expect(output).toContain("Usage");
    exitSpy.mockRestore();
  });

  it("recall uses default limit 5 when --limit flag is absent", async () => {
    vi.mocked(runSearch).mockResolvedValueOnce(undefined);
    await runCLI("recall", ["test query"], {}); // no limit in flags
    expect(runSearch).toHaveBeenCalledWith("test query", 5);
  });

  it("recall falls back to limit 5 when --limit is non-numeric", async () => {
    vi.mocked(runSearch).mockResolvedValueOnce(undefined);
    await runCLI("recall", ["test query"], { limit: "abc" }); // parseInt("abc") → NaN → || 5
    expect(runSearch).toHaveBeenCalledWith("test query", 5);
  });
});
