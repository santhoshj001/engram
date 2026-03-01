#!/usr/bin/env node
// bin/engram.js
// CLI entry point for the `engram` command.
// Usage:
//   engram recall "..."        → semantic search
//   engram index               → bulk-index all existing sessions
//   engram stats               → show index statistics

import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));

const MAX_SEARCH_LIMIT = 100;

export async function runCLI(command, positionals, flags) {
  switch (command) {
    case "recall": {
      const query = positionals.join(" ");
      if (!query) {
        console.error('Usage: engram recall "your search query"');
        process.exit(1);
      }
      const { runSearch } = await import(join(__dirname, "../scripts/search.js"));
      const limit = Math.min(Math.max(1, parseInt(flags.limit ?? "5") || 5), MAX_SEARCH_LIMIT);
      const searchResult = await runSearch(query, limit);
      // searchResult may be undefined if mocked; extract results if present
      const results = searchResult?.results ?? [];
      if (results.length === 0) {
        console.log(`\n  No sessions found matching: "${query}"\n`);
      } else {
        results.forEach((r, i) => {
          console.log(`\n  ${i + 1}. ${r.title ?? r.id}`);
        });
      }
      break;
    }

    case "index": {
      const { runIndexAll } = await import(join(__dirname, "../scripts/indexer.js"));
      await runIndexAll({ all: !!flags.all });
      break;
    }

    case "stats": {
      const { getStats } = await import(join(__dirname, "../scripts/db.js"));
      const { count, lastIndexed, dbPath } = getStats();
      console.log(`\n  Engram Index Stats`);
      console.log(`  Sessions indexed: ${count}`);
      console.log(`  Last indexed:     ${lastIndexed?.toLocaleString() || "never"}`);
      console.log(`  Database:         ${dbPath}\n`);
      break;
    }

    default: {
      console.log(`
  engram — Memory for Claude Code

  Commands:
    engram recall "..."     Semantic search across all indexed sessions
    engram index            Index all existing sessions (run once on install)
    engram stats            Show index size and last-indexed time

  Examples:
    engram recall "the caching discussion"
    engram recall "auth flow with JWT"
    engram recall "database schema multi-tenant"
    `);
      break;
    }
  }
}

// Only run when invoked directly (not when imported for testing)
const _isDirectRun = process.argv[1]?.includes("engram.js");
if (_isDirectRun) {
  const { parseArgs } = await import("util");
  const { positionals, values: flags } = parseArgs({
    allowPositionals: true,
    options: {
      "all":   { type: "boolean", default: false },
      "limit": { type: "string",  default: "5" },
    },
    strict: false,
  });

  const command = positionals[0];
  await runCLI(command, positionals.slice(1), flags);
}
