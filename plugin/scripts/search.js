// scripts/search.js
// Searches indexed Claude Code sessions by semantic similarity.
// Called by `engram recall "..."` or the /engram:find skill.

import { existsSync } from "fs";
import { searchSessions, getStats } from "./db.js";
import { generateEmbedding } from "./embedder.js";

// ─── Formatting ──────────────────────────────────────────────────────────────

function formatRelativeDate(unixTimestamp) {
  if (!unixTimestamp) return "unknown";
  const diff = Date.now() - unixTimestamp * 1000;
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);
  if (hours < 1) return "just now";
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;
  return new Date(unixTimestamp * 1000).toLocaleDateString();
}

function formatScore(distance) {
  // Convert L2 distance to a 0-100 relevance score.
  // With mean-normalized embeddings, L2 distance is bounded [0, 2]:
  //   distance=0 → identical (score=100), distance=2 → orthogonal (score=0).
  return Math.max(0, Math.round((1 - distance / 2) * 100));
}

// ─── Exported function (used by bin/engram.js) ────────────────────────────────

export { formatRelativeDate, formatScore };

export async function runSearch(query, limit = 5, { afterTimestamp } = {}) {
  const embedding = await generateEmbedding(query);
  const results = searchSessions(embedding, limit, { afterTimestamp });
  return { results, query };
}

// ─── Entry Point (called directly via CLI or skill) ────────────────────────

const _isDirectRun = process.argv[1]?.endsWith("search.js");
if (_isDirectRun) {
  const { parseArgs } = await import("util");
  const { values: args, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      "query": { type: "string" },
      "limit": { type: "string", default: "5" },
      "stats": { type: "boolean", default: false },
      "json": { type: "boolean", default: false },
      "markdown": { type: "boolean", default: false },
    }
  });

  if (args.stats) {
    const { count, lastIndexed, dbPath } = getStats();
    console.log(`\n  Engram Index Stats`);
    console.log(`  Sessions indexed: ${count}`);
    console.log(`  Last indexed:     ${lastIndexed?.toLocaleString() || "never"}`);
    console.log(`  Database:         ${dbPath}\n`);
    process.exit(0);
  }

  // Support both --query "text" and bare positionals (from skill ! commands)
  const query = args.query || positionals.join(" ");

  if (query) {
    const { results } = await runSearch(query, parseInt(args.limit));
    if (args.markdown) {
      // Markdown output for Claude Code command rendering
      if (results.length === 0) {
        console.log(`No sessions found matching "${query}".`);
      } else {
        console.log(`## ${results.length} sessions matched "${query}"\n`);
        for (let i = 0; i < results.length; i++) {
          const r = results[i];
          const when = formatRelativeDate(r.indexed_at);
          const tags = r.tags ? JSON.parse(r.tags) : [];
          const tagStr = tags.length > 0 ? tags.slice(0, 4).map(t => `\`${t}\``).join(' ') : '';
          console.log(`### ${i + 1}. ${r.title || '(untitled)'}`);
          console.log(`${r.summary || ''}`);
          console.log(`> ${when} · ${r.turn_count} turns ${tagStr}`);
          console.log(`> Resume: \`claude --resume ${r.id}\``);
          console.log();
        }
      }
    } else if (args.json) {
      // JSON output for programmatic use
      const output = results.map(r => ({
        id: r.id,
        title: r.title,
        summary: r.summary,
        cwd: r.cwd,
        tags: r.tags ? JSON.parse(r.tags) : [],
        turn_count: r.turn_count,
        date: formatRelativeDate(r.indexed_at),
        score: formatScore(r.distance),
        resumable: !!(r.transcript_path && existsSync(r.transcript_path)),
      }));
      console.log(JSON.stringify({ query, results: output }, null, 2));
    } else if (results.length === 0) {
      console.log(`\n  No sessions found matching: "${query}"\n`);
    } else {
      console.log(`\n  Found ${results.length} result(s) for: "${query}"\n`);
      for (const r of results) {
        const score = formatScore(r.distance);
        const when = formatRelativeDate(r.indexed_at);
        const tags = r.tags ? JSON.parse(r.tags).join(", ") : "";
        console.log(`  [${score}%] ${r.title}`);
        console.log(`       ${r.summary}`);
        console.log(`       ${r.cwd} · ${when}${tags ? ` · ${tags}` : ""}`);
        console.log(`       claude --resume ${r.id}`);
        console.log();
      }
    }
  }
}
