// scripts/search.js
// Searches indexed Claude Code sessions by semantic similarity.
// Called by `engram recall "..."` or the /engram:find skill.

import { searchSessions, getStats } from "./db.js";

// ─── Embedder ────────────────────────────────────────────────────────────────

let _embedder = null;

async function getEmbedder() {
  if (_embedder) return _embedder;
  const { pipeline } = await import("@huggingface/transformers");
  _embedder = await pipeline("feature-extraction", "Xenova/gte-base", { dtype: "fp32" });
  return _embedder;
}

async function generateEmbedding(text) {
  const embedder = await getEmbedder();
  const output = await embedder(text, { pooling: "mean", normalize: true });
  return Array.from(output.data);
}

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

export async function runSearch(query, limit = 5) {
  const embedding = await generateEmbedding(query);
  const results = searchSessions(embedding, limit);
  return { results, query };
}

// ─── Entry Point (called directly via CLI or skill) ────────────────────────

const _isDirectRun = process.argv[1]?.endsWith("search.js");
if (_isDirectRun) {
  const { parseArgs } = await import("util");
  const { values: args } = parseArgs({
    options: {
      "query": { type: "string" },
      "limit": { type: "string", default: "5" },
      "stats": { type: "boolean", default: false },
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

  if (args.query) {
    const { results, query } = await runSearch(args.query, parseInt(args.limit));
    if (results.length === 0) {
      console.log(`\n  No sessions found matching: "${query}"\n`);
    } else {
      console.log(`\n  Found ${results.length} result(s) for: "${query}"\n`);
    }
  }
}
