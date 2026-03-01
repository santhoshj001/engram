import { describe, it, expect } from "vitest";
import { readFileSync, existsSync, statSync, mkdirSync, rmSync, writeFileSync } from "fs";
import { execFileSync } from "child_process";
import { join, dirname } from "path";
import { tmpdir } from "os";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = join(__dirname, "..", "..");

describe("hooks configuration (hooks/hooks.json)", () => {
  const hooksPath = join(PLUGIN_ROOT, "hooks", "hooks.json");

  it("is valid JSON", () => {
    const raw = readFileSync(hooksPath, "utf-8");
    expect(() => JSON.parse(raw)).not.toThrow();
  });

  it("has a top-level 'hooks' object", () => {
    const config = JSON.parse(readFileSync(hooksPath, "utf-8"));
    expect(config.hooks).toBeDefined();
    expect(typeof config.hooks).toBe("object");
  });

  it("uses valid event names", () => {
    const validEvents = [
      "PreToolUse", "PostToolUse", "PostToolUseFailure",
      "PermissionRequest", "UserPromptSubmit", "Notification",
      "Stop", "SubagentStart", "SubagentStop",
      "SessionStart", "SessionEnd",
      "TeammateIdle", "TaskCompleted", "PreCompact",
    ];
    const config = JSON.parse(readFileSync(hooksPath, "utf-8"));
    for (const event of Object.keys(config.hooks)) {
      expect(validEvents).toContain(event);
    }
  });

  it("SessionEnd hook exists", () => {
    const config = JSON.parse(readFileSync(hooksPath, "utf-8"));
    expect(config.hooks.SessionEnd).toBeDefined();
    expect(config.hooks.SessionEnd.length).toBeGreaterThan(0);
  });

  it("hook commands use ${CLAUDE_PLUGIN_ROOT} variable", () => {
    const config = JSON.parse(readFileSync(hooksPath, "utf-8"));
    for (const [, entries] of Object.entries(config.hooks)) {
      for (const entry of entries) {
        for (const hook of entry.hooks) {
          if (hook.type === "command") {
            expect(hook.command).toContain("${CLAUDE_PLUGIN_ROOT}");
          }
        }
      }
    }
  });

  it("hook has valid type field", () => {
    const validTypes = ["command", "prompt", "agent"];
    const config = JSON.parse(readFileSync(hooksPath, "utf-8"));
    for (const [, entries] of Object.entries(config.hooks)) {
      for (const entry of entries) {
        for (const hook of entry.hooks) {
          expect(validTypes).toContain(hook.type);
        }
      }
    }
  });
});

describe("session-end.sh hook script", () => {
  const scriptPath = join(PLUGIN_ROOT, "hooks", "session-end.sh");

  it("exists", () => {
    expect(existsSync(scriptPath)).toBe(true);
  });

  it("is executable", () => {
    const stat = statSync(scriptPath);
    // Check owner execute bit (0o100)
    expect(stat.mode & 0o111).toBeGreaterThan(0);
  });

  it("has a bash shebang", () => {
    const content = readFileSync(scriptPath, "utf-8");
    expect(content.startsWith("#!/")).toBe(true);
    expect(content).toMatch(/^#!.*bash/);
  });

  it("reads stdin for JSON payload", () => {
    const content = readFileSync(scriptPath, "utf-8");
    // Should read from stdin (cat or read)
    expect(content).toContain("$(cat)");
  });

  it("extracts session_id, transcript_path, cwd from JSON", () => {
    const content = readFileSync(scriptPath, "utf-8");
    expect(content).toContain("session_id");
    expect(content).toContain("transcript_path");
    expect(content).toContain("cwd");
  });

  it("uses ${CLAUDE_PLUGIN_ROOT} for script path", () => {
    const content = readFileSync(scriptPath, "utf-8");
    expect(content).toContain("${CLAUDE_PLUGIN_ROOT}");
  });

  it("exits 0 on missing jq", () => {
    const content = readFileSync(scriptPath, "utf-8");
    expect(content).toContain("command -v jq");
    expect(content).toContain("exit 0");
  });

  it("handles valid JSON input and missing transcript gracefully", () => {
    // Feed valid JSON with a nonexistent transcript path
    const input = JSON.stringify({
      session_id: "test-123",
      transcript_path: "/nonexistent/file.jsonl",
      cwd: "/test",
    });

    // Run the script with CLAUDE_PLUGIN_ROOT set, expect exit 0 (graceful bail)
    const result = execFileSync("bash", [scriptPath], {
      input,
      encoding: "utf-8",
      env: { ...process.env, CLAUDE_PLUGIN_ROOT: PLUGIN_ROOT },
      timeout: 5000,
    });
    // Script should exit 0 — execFileSync not throwing proves exit code 0
    expect(result).toBeDefined();
  });

  it("handles empty stdin gracefully", () => {
    // Empty input should cause jq to fail, script should exit 0
    expect(() =>
      execFileSync("bash", [scriptPath], {
        input: "",
        encoding: "utf-8",
        env: { ...process.env, CLAUDE_PLUGIN_ROOT: PLUGIN_ROOT },
        timeout: 5000,
      })
    ).not.toThrow();
  });

  it("handles malformed JSON stdin gracefully", () => {
    expect(() =>
      execFileSync("bash", [scriptPath], {
        input: "not json at all",
        encoding: "utf-8",
        env: { ...process.env, CLAUDE_PLUGIN_ROOT: PLUGIN_ROOT },
        timeout: 5000,
      })
    ).not.toThrow();
  });

  it("writes log to ENGRAM_DIR when set, not ~/.engram", () => {
    const customDir = join(tmpdir(), `engram-hook-log-test-${Date.now()}`);
    mkdirSync(customDir, { recursive: true });

    // Create a minimal fake plugin root with a stub indexer that exits immediately.
    // This satisfies the CLAUDE_PLUGIN_ROOT validation (must be a real directory)
    // while keeping the test fast (no model downloads or claude -p calls).
    const fakePluginRoot = join(customDir, "fake-plugin");
    mkdirSync(join(fakePluginRoot, "scripts"), { recursive: true });
    writeFileSync(join(fakePluginRoot, "scripts", "indexer.js"), "process.exit(0);\n");

    // Use a real fixture file — hook exits early if transcript doesn't exist
    const transcriptPath = join(PLUGIN_ROOT, "tests", "fixtures", "sample-transcript.jsonl");
    const input = JSON.stringify({
      session_id: "hook-log-dir-test",
      transcript_path: transcriptPath,
      cwd: "/test",
    });

    execFileSync("bash", [scriptPath], {
      input,
      encoding: "utf-8",
      env: { ...process.env, CLAUDE_PLUGIN_ROOT: fakePluginRoot, ENGRAM_DIR: customDir },
      timeout: 5000,
    });

    // Log file should exist in the custom dir (created by bash's >> redirect)
    expect(existsSync(join(customDir, "indexer.log"))).toBe(true);
    rmSync(customDir, { recursive: true, force: true });
  });
});
