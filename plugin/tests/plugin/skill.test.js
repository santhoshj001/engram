import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = join(__dirname, "..", "..");

describe("engram:find skill", () => {
  const skillDir = join(PLUGIN_ROOT, "skills", "find");
  const skillPath = join(skillDir, "SKILL.md");

  it("SKILL.md exists in skills/find/", () => {
    expect(existsSync(skillPath)).toBe(true);
  });

  it("has YAML frontmatter with --- delimiters", () => {
    const content = readFileSync(skillPath, "utf-8");
    expect(content.startsWith("---")).toBe(true);
    const secondDelim = content.indexOf("---", 3);
    expect(secondDelim).toBeGreaterThan(3);
  });

  it("frontmatter has 'name' field", () => {
    const content = readFileSync(skillPath, "utf-8");
    const frontmatter = content.split("---")[1];
    expect(frontmatter).toContain("name:");
  });

  it("frontmatter has 'description' field", () => {
    const content = readFileSync(skillPath, "utf-8");
    const frontmatter = content.split("---")[1];
    expect(frontmatter).toContain("description:");
  });

  it("description is meaningful (not empty, >20 chars)", () => {
    const content = readFileSync(skillPath, "utf-8");
    const frontmatter = content.split("---")[1];
    const descMatch = frontmatter.match(/description:\s*(.+)/);
    expect(descMatch).not.toBeNull();
    expect(descMatch[1].trim().length).toBeGreaterThan(20);
  });

  it("uses $ARGUMENTS placeholder for user input", () => {
    const content = readFileSync(skillPath, "utf-8");
    expect(content).toContain("$ARGUMENTS");
  });

  it("invokes search.js via ${CLAUDE_PLUGIN_ROOT}", () => {
    const content = readFileSync(skillPath, "utf-8");
    expect(content).toContain("${CLAUDE_PLUGIN_ROOT}");
    expect(content).toContain("search.js");
  });

  it("passes --query argument to search.js", () => {
    const content = readFileSync(skillPath, "utf-8");
    expect(content).toContain("--query");
  });
});
