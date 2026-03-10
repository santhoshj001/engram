# Engram

> *Memory for Claude Code.* Find any past session by meaning, not by scrolling.

```bash
engram recall "the caching discussion"
engram recall "auth flow with JWT"
engram recall "database schema for multi-tenant"
```

Every Claude Code session is automatically indexed when it ends. Search by meaning, not keywords. Resume instantly.

## Why

You open dozens of Claude Code sessions a day. The built-in `/resume` picker shows only 10. You remember sessions by meaning — *"the session where we discussed caching"* — not by ID or timestamp.

Engram indexes every session semantically, so you search the way you think.

## Install

**Prerequisites:** Node.js >= 18, `jq` on PATH.

```bash
# Clone and install
git clone https://github.com/anthropics/engram.git
cd engram/plugin
npm install

# Load as a Claude Code plugin
claude --plugin-dir ./plugin
```

Or install from a marketplace (when published):
```bash
/plugin install engram
```

## Quick Start

**1. Index existing sessions** (one-time, takes ~30s per session):
```bash
cd plugin
node bin/engram.js index          # last 30 days
node bin/engram.js index --all    # everything
```

**2. Search by meaning:**
```bash
node bin/engram.js recall "caching strategy"
```

**3. Resume a session:**
```bash
claude --resume <session-id>
```

**Inside Claude Code**, use the slash command:
```
/engram:find "the authentication discussion"
```

After the plugin is loaded, new sessions are indexed automatically via the `SessionEnd` hook. No manual steps needed.

## How It Works

```
Session ends
  -> SessionEnd hook fires (async, zero latency to user)
  -> Parse JSONL transcript, extract user/assistant turns
  -> Summarize via claude -p --model haiku (title, summary, tags)
  -> Embed via Xenova/gte-base ONNX (768-dim, fully local)
  -> Store in ~/.engram/index.db (SQLite + sqlite-vec)

engram recall "query"
  -> Embed query with same model
  -> KNN search on vec_sessions
  -> Display ranked results with resume commands
```

**Local-first.** Embeddings run on-device. No data leaves your machine. Summarization uses your existing Claude Code auth.

## CLI Reference

| Command | Description |
|---------|-------------|
| `engram recall "..."` | Semantic search across all indexed sessions |
| `engram recall "..." --limit 10` | Return more results (default: 5) |
| `engram index` | Bulk-index sessions from last 30 days |
| `engram index --all` | Bulk-index all sessions |
| `engram stats` | Show index size, session count, last indexed |

## Data Storage

All data is stored locally at `~/.engram/`:

| File | Contents |
|------|----------|
| `index.db` | SQLite database with session metadata + vector embeddings |
| `indexer.log` | Indexing output from SessionEnd hook |

The database has two tables:
- `sessions` — metadata (id, cwd, title, summary, tags, turn_count, transcript_path)
- `vec_sessions` — sqlite-vec virtual table with 768-dim float embeddings

## Project Structure

```
plugin/
  .claude-plugin/plugin.json    Plugin manifest
  bin/engram.js                 CLI entry point
  scripts/
    db.js                       SQLite + sqlite-vec schema and queries
    indexer.js                  Transcript parser, summarizer, embedder
    search.js                   KNN search and result formatter
  hooks/
    hooks.json                  SessionEnd hook config
    session-end.sh              Hook script (receives JSON via stdin)
  commands/find.md              /engram:find slash command
  tests/                        Unit, integration, plugin validation tests
```

## Development

```bash
cd plugin
npm install
npm test                        # 98 tests across 11 files
npm run test:unit               # pure logic tests
npm run test:integration        # real SQLite DB in temp dir
npx vitest run --coverage       # coverage report (84% overall)
```

```bash
npm run build                   # compile Ink/React TUI → dist/engram.js (required)
```

## Tech Stack

| Component | Choice | Why |
|-----------|--------|-----|
| Vector store | sqlite-vec + better-sqlite3 | Zero infrastructure, ships in plugin |
| Embeddings | Xenova/gte-base via @huggingface/transformers v3 | Fully local ONNX, ~50ms/embed, 768-dim |
| Summarization | `claude -p --model haiku` | Zero config, uses existing auth |
| Indexing trigger | SessionEnd hook (async) | Official plugin API, zero user latency |
| Language | Node.js ES6 modules | Matches Claude Code ecosystem |
| Tests | Vitest | ESM-native, fast |

## Requirements

- Node.js >= 18
- Claude Code >= 1.0.33
- `jq` (for hook script JSON parsing)
- macOS or Linux (better-sqlite3 prebuilds)

## License

MIT
