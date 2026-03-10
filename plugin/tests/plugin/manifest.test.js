import { describe, it, expect } from "vitest";
import { readFileSync, existsSync, statSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = join(__dirname, "..", "..");

describe("plugin manifest (.claude-plugin/plugin.json)", () => {
  const manifestPath = join(PLUGIN_ROOT, ".claude-plugin", "plugin.json");

  it("exists at .claude-plugin/plugin.json", () => {
    expect(existsSync(manifestPath)).toBe(true);
  });

  it("is valid JSON", () => {
    const raw = readFileSync(manifestPath, "utf-8");
    expect(() => JSON.parse(raw)).not.toThrow();
  });

  it("has required 'name' field", () => {
    const manifest = JSON.parse(readFileSync(manifestPath, "utf-8"));
    expect(manifest.name).toBeDefined();
    expect(typeof manifest.name).toBe("string");
    expect(manifest.name.length).toBeGreaterThan(0);
  });

  it("name is kebab-case with no spaces", () => {
    const manifest = JSON.parse(readFileSync(manifestPath, "utf-8"));
    expect(manifest.name).toMatch(/^[a-z0-9-]+$/);
  });

  it("has a version field", () => {
    const manifest = JSON.parse(readFileSync(manifestPath, "utf-8"));
    expect(manifest.version).toBeDefined();
    expect(manifest.version).toMatch(/^\d+\.\d+\.\d+/);
  });

  it("has a description", () => {
    const manifest = JSON.parse(readFileSync(manifestPath, "utf-8"));
    expect(manifest.description).toBeDefined();
    expect(manifest.description.length).toBeGreaterThan(0);
  });

  it("hooks path uses relative ./prefix", () => {
    const manifest = JSON.parse(readFileSync(manifestPath, "utf-8"));
    if (manifest.hooks) {
      expect(manifest.hooks).toMatch(/^\.\//);
    }
  });

  it("hooks path points to an existing file", () => {
    const manifest = JSON.parse(readFileSync(manifestPath, "utf-8"));
    if (manifest.hooks) {
      const hooksPath = join(PLUGIN_ROOT, manifest.hooks.replace(/^\.\//, ""));
      expect(existsSync(hooksPath)).toBe(true);
    }
  });
});

describe("plugin directory structure", () => {
  it("components are at plugin root, not inside .claude-plugin/", () => {
    const insideManifestDir = join(PLUGIN_ROOT, ".claude-plugin");
    // These directories should NOT exist inside .claude-plugin/
    for (const dir of ["commands", "agents", "skills", "hooks", "scripts"]) {
      expect(existsSync(join(insideManifestDir, dir))).toBe(false);
    }
  });

  it("commands/ directory exists at plugin root", () => {
    expect(existsSync(join(PLUGIN_ROOT, "commands"))).toBe(true);
  });

  it("hooks/ directory exists at plugin root", () => {
    expect(existsSync(join(PLUGIN_ROOT, "hooks"))).toBe(true);
  });

  it("scripts/ directory exists at plugin root", () => {
    expect(existsSync(join(PLUGIN_ROOT, "scripts"))).toBe(true);
  });
});
