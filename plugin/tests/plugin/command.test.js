import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = join(__dirname, "..", "..");

describe("engram:find command", () => {
  const commandPath = join(PLUGIN_ROOT, "commands", "find.md");

  it("find.md exists in commands/", () => {
    expect(existsSync(commandPath)).toBe(true);
  });

  it("has YAML frontmatter with --- delimiters", () => {
    const content = readFileSync(commandPath, "utf-8");
    expect(content.startsWith("---")).toBe(true);
    const secondDelim = content.indexOf("---", 3);
    expect(secondDelim).toBeGreaterThan(3);
  });

  it("frontmatter has 'description' field", () => {
    const content = readFileSync(commandPath, "utf-8");
    const frontmatter = content.split("---")[1];
    expect(frontmatter).toContain("description:");
  });

  it("uses $ARGUMENTS placeholder for user input", () => {
    const content = readFileSync(commandPath, "utf-8");
    expect(content).toContain("$ARGUMENTS");
  });

  it("invokes engram recall with --static flag", () => {
    const content = readFileSync(commandPath, "utf-8");
    expect(content).toContain("engram recall");
    expect(content).toContain("--static");
  });

  it("passes $ARGUMENTS to engram recall", () => {
    const content = readFileSync(commandPath, "utf-8");
    expect(content).toContain("engram recall $ARGUMENTS --static");
  });

  it("skills/find/ directory no longer exists", () => {
    const skillDir = join(PLUGIN_ROOT, "skills", "find");
    expect(existsSync(skillDir)).toBe(false);
  });
});
