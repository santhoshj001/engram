#!/usr/bin/env node
// scripts/install.js
// Installs the Engram plugin into Claude Code as a local plugin.
//
// Build flavors:
//   debug   — symlinks the source directory (edits are live, no reinstall needed)
//             DB stored in ~/.engram-debug/ (isolated from production data)
//   release — copies a clean snapshot, installs production deps only
//             DB stored in ~/.engram/
//
// Usage:
//   node scripts/install.js              → install debug (default)
//   node scripts/install.js --flavor debug
//   node scripts/install.js --flavor release
//   node scripts/install.js --uninstall
//   node scripts/install.js --status

import { readFileSync, writeFileSync, mkdirSync, cpSync, existsSync, rmSync, symlinkSync, lstatSync } from "fs";
import { join, dirname } from "path";
import { homedir } from "os";
import { fileURLToPath } from "url";
import { execFileSync, spawnSync } from "child_process";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PLUGIN_SRC = join(__dirname, ".."); // the plugin/ directory

// ─── Colors ──────────────────────────────────────────────────────────────────

const c = {
  reset:   "\x1b[0m",
  bold:    "\x1b[1m",
  dim:     "\x1b[2m",
  green:   "\x1b[32m",
  yellow:  "\x1b[33m",
  cyan:    "\x1b[36m",
  red:     "\x1b[31m",
  magenta: "\x1b[35m",
};
const CLAUDE_DIR = join(homedir(), ".claude");
const PLUGINS_DIR = join(CLAUDE_DIR, "plugins");
const CACHE_DIR = join(PLUGINS_DIR, "cache", "engram-local", "engram");
const INSTALLED_JSON = join(PLUGINS_DIR, "installed_plugins.json");
const PLUGIN_KEY = "engram@engram-local";

// ─── installed_plugins.json helpers ──────────────────────────────────────────

function loadInstalled() {
  if (!existsSync(INSTALLED_JSON)) return { version: 2, plugins: {} };
  return JSON.parse(readFileSync(INSTALLED_JSON, "utf-8"));
}

function saveInstalled(data) {
  writeFileSync(INSTALLED_JSON, JSON.stringify(data, null, 2) + "\n");
}

// ─── Status ───────────────────────────────────────────────────────────────────

function status() {
  const data = loadInstalled();
  const entry = data.plugins[PLUGIN_KEY]?.[0];
  if (!entry) {
    console.log(`${c.yellow}engram: not installed${c.reset}`);
    return;
  }
  const flavor = entry.installPath.endsWith("/debug") ? "debug" : "release";
  const alive = existsSync(entry.installPath);
  const flavorColor = flavor === "debug" ? c.yellow : c.green;
  console.log(`${c.bold}engram${c.reset}: installed ${c.cyan}v${entry.version}${c.reset} (${flavorColor}${flavor}${c.reset})`);
  console.log(`  install path : ${c.dim}${entry.installPath}${c.reset} ${alive ? `${c.green}✓${c.reset}` : `${c.red}[MISSING]${c.reset}`}`);
  console.log(`  installed at : ${c.dim}${entry.installedAt}${c.reset}`);
  if (flavor === "debug") {
    console.log(`  DB / logs    : ${c.dim}~/.engram-debug/${c.reset}`);
    console.log(`  live edits   : ${c.green}yes${c.reset} (symlink to source)`);
  } else {
    console.log(`  DB / logs    : ${c.dim}~/.engram/${c.reset}`);
    console.log(`  live edits   : ${c.dim}no${c.reset} (snapshot copy)`);
  }
}

// ─── Install ──────────────────────────────────────────────────────────────────

function install(flavor) {
  const pkg = JSON.parse(readFileSync(join(PLUGIN_SRC, "package.json"), "utf-8"));
  const installPath = join(CACHE_DIR, flavor);
  const dbDir = flavor === "debug" ? "~/.engram-debug" : "~/.engram";

  const flavorColor = flavor === "debug" ? c.yellow : c.green;
  console.log(`\n${c.bold}engram install${c.reset} — ${flavorColor}${flavor}${c.reset} ${c.cyan}v${pkg.version}${c.reset}`);
  console.log(`  source  : ${c.dim}${PLUGIN_SRC}${c.reset}`);
  console.log(`  install : ${c.dim}${installPath}${c.reset}`);
  console.log(`  db/logs : ${c.dim}${dbDir}/${c.reset}\n`);

  // Build the distribution bundle first
  console.log(`  ${c.dim}running npm run build ...${c.reset}`);
  const buildResult = spawnSync('node', ['esbuild.config.js'], {
    cwd: PLUGIN_SRC,
    stdio: 'inherit',
  });
  if (buildResult.status !== 0) {
    console.error(`  ${c.red}build failed${c.reset} (exit ${buildResult.status})`);
    process.exit(buildResult.status ?? 1);
  }
  console.log(`  ${c.green}build succeeded${c.reset}\n`);

  // Remove existing install for this flavor
  if (existsSync(installPath) || isSymlink(installPath)) {
    rmSync(installPath, { recursive: true, force: true });
    console.log(`  ${c.dim}removed existing ${flavor} install${c.reset}`);
  }

  mkdirSync(join(CACHE_DIR), { recursive: true });

  if (flavor === "debug") {
    // Symlink so source edits are immediately live — no reinstall needed
    symlinkSync(PLUGIN_SRC, installPath);
    console.log(`  ${c.green}created symlink${c.reset}: ${c.dim}${installPath}${c.reset}`);
    console.log(`    ${c.dim}→ ${PLUGIN_SRC}${c.reset}`);
  } else {
    // Copy snapshot, skip dev artifacts
    const EXCLUDE = ["/node_modules", "/coverage", "/tests", "/.git"];
    cpSync(PLUGIN_SRC, installPath, {
      recursive: true,
      filter: (src) => {
        const rel = src.slice(PLUGIN_SRC.length);
        return !EXCLUDE.some(ex => rel.startsWith(ex));
      },
    });
    console.log(`  ${c.green}copied source${c.reset} ${c.dim}(excluding node_modules, tests, coverage)${c.reset}`);

    // Install production dependencies only
    console.log(`  ${c.dim}running npm install --omit=dev ...${c.reset}`);
    execFileSync("npm", ["install", "--omit=dev"], {
      cwd: installPath,
      stdio: "inherit",
    });
    console.log(`  ${c.green}production deps installed${c.reset}`);
  }

  // Register in installed_plugins.json
  const data = loadInstalled();
  data.plugins[PLUGIN_KEY] = [{
    scope: "user",
    installPath,
    version: pkg.version,
    installedAt: new Date().toISOString(),
    lastUpdated: new Date().toISOString(),
    gitCommitSha: "local",
  }];
  saveInstalled(data);

  console.log(`\n  ${c.green}registered as${c.reset}: ${c.bold}${PLUGIN_KEY}${c.reset}`);
  console.log(`\n${c.cyan}Restart Claude Code to apply.${c.reset}\n`);
}

// ─── Uninstall ────────────────────────────────────────────────────────────────

function uninstall() {
  const data = loadInstalled();
  const entries = data.plugins[PLUGIN_KEY];
  if (!entries?.length) {
    console.log(`${c.yellow}engram: not installed — nothing to remove${c.reset}`);
    return;
  }
  for (const entry of entries) {
    if (existsSync(entry.installPath) || isSymlink(entry.installPath)) {
      rmSync(entry.installPath, { recursive: true, force: true });
      console.log(`${c.red}removed${c.reset}: ${c.dim}${entry.installPath}${c.reset}`);
    }
  }
  delete data.plugins[PLUGIN_KEY];
  saveInstalled(data);
  console.log(`${c.green}engram: uninstalled.${c.reset} ${c.cyan}Restart Claude Code to apply.${c.reset}`);
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function isSymlink(p) {
  try { return lstatSync(p).isSymbolicLink(); } catch { return false; }
}

// ─── Entry Point ──────────────────────────────────────────────────────────────

const { parseArgs } = await import("util");
const { values: args } = parseArgs({
  options: {
    flavor:    { type: "string",  default: "debug" },
    uninstall: { type: "boolean", default: false },
    status:    { type: "boolean", default: false },
  },
});

if (args.status) {
  status();
} else if (args.uninstall) {
  uninstall();
} else {
  if (!["debug", "release"].includes(args.flavor)) {
    console.error(`${c.red}error${c.reset}: unknown flavor "${args.flavor}" — use debug or release`);
    process.exit(1);
  }
  install(args.flavor);
}
