import { describe, it, expect, afterAll } from "vitest";
import { execFileSync } from "child_process";
import { mkdirSync, rmSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { tmpdir } from "os";

const __dirname = dirname(fileURLToPath(import.meta.url));
const BIN = join(__dirname, "..", "..", "bin", "engram.js");

// Isolated DB for CLI tests
const TEST_DIR = join(tmpdir(), `engram-test-cli-${Date.now()}-${Math.random().toString(36).slice(2)}`);
mkdirSync(TEST_DIR, { recursive: true });

const execOpts = {
  encoding: "utf-8",
  env: { ...process.env, ENGRAM_DIR: TEST_DIR },
  timeout: 15000,
};

afterAll(() => {
  rmSync(TEST_DIR, { recursive: true, force: true });
});

describe("engram CLI", () => {
  it("prints help with no arguments", () => {
    const output = execFileSync("node", [BIN], execOpts);
    expect(output).toContain("engram — Memory for Claude Code");
    expect(output).toContain("recall");
    expect(output).toContain("index");
    expect(output).toContain("stats");
  });

  it("prints help for unknown command", () => {
    const output = execFileSync("node", [BIN, "unknown"], execOpts);
    expect(output).toContain("engram — Memory for Claude Code");
  });

  it("stats command works against empty DB", () => {
    const output = execFileSync("node", [BIN, "stats"], execOpts);
    expect(output).toContain("Sessions indexed: 0");
    expect(output).toContain("Last indexed:");
    expect(output).toContain("never");
  });

  it("recall without query prints usage error", () => {
    try {
      execFileSync("node", [BIN, "recall"], execOpts);
      expect.fail("should have exited with error");
    } catch (err) {
      expect(err.stderr || err.stdout).toContain("Usage");
    }
  });
});
