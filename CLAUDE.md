# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**Engram** is a Claude Code plugin that provides semantic memory search over past sessions. Sessions are auto-indexed at end via a `SessionEnd` hook. Users search with `engram recall "query"` or `/engram:find "query"`.

## Quick Reference

```bash
cd plugin
npm install               # install deps
npm run build             # compile Ink/React TUI → dist/engram.js (required before running)
npm test                  # run all tests
npm run test:unit         # unit tests only
npm run test:integration  # integration tests only
npx vitest run tests/unit/indexer.test.js  # run a single test file
npx vitest run --coverage # coverage report
```

Pure ES6 modules (Node.js >= 18, `jq` required on PATH). Build step required for the TUI binary.

## Plugin Installation (for local development)

```bash
cd plugin
npm run install:debug     # symlink source → live edits, DB at ~/.engram-debug/
npm run install:release   # snapshot copy, prod deps only, DB at ~/.engram/
npm run uninstall         # remove plugin registration
npm run plugin:status     # check install state
```

Debug flavor symlinks the source directory so code changes are immediately live without reinstalling. Restart Claude Code after install/uninstall.

## Architecture

```
SessionEnd hook -> hooks/session-end.sh (async)
    -> scripts/indexer.js --session-id --transcript --cwd
        -> parse JSONL transcript
        -> summarize via claude -p --model haiku
        -> embed via local ONNX (Xenova/gte-base, 768-dim)
        -> store in ~/.engram/index.db (SQLite + sqlite-vec)

engram recall "query" -> dist/engram.js (compiled from src/bin/engram.jsx)
    -> scripts/search.js -> embed query -> KNN search on vec_sessions
    -> Ink/React TUI renders ranked results (or --static for non-interactive output)
```

### Two CLI entry points

- **`src/bin/engram.jsx`** — Active entry point. Ink/React TUI compiled by esbuild to `dist/engram.js`. This is the installed binary.
- **`bin/engram.js`** — Legacy plain-text CLI. Still used by unit and integration tests (no React rendering needed).

Do not remove `bin/engram.js` — the test suites depend on it.

### Build pipeline

esbuild bundles `src/bin/engram.jsx` → `dist/engram.js` with JSX automatic transform. Native modules (`better-sqlite3`, `sqlite-vec`, `@huggingface/transformers`) are marked external since esbuild can't bundle them. A CJS `require` polyfill banner is injected for Ink's CJS dependencies in the ESM output.

## Key Files

| File | Purpose |
|------|---------|
| `plugin/src/bin/engram.jsx` | Active TUI entry point — routes recall/index/stats to Ink components |
| `plugin/dist/engram.js` | Compiled binary (esbuild output — run `npm run build` to generate) |
| `plugin/bin/engram.js` | Legacy CLI entry point — used by unit/integration tests |
| `plugin/scripts/db.js` | SQLite + sqlite-vec schema, queries. `ENGRAM_DIR` env var overrides DB location |
| `plugin/scripts/indexer.js` | `parseTranscript`, `buildDigest`, `resolveCwd`, `indexSession`, `indexAll` |
| `plugin/scripts/search.js` | `formatRelativeDate`, `formatScore`, `runSearch` |
| `plugin/src/ui/` | Ink/React components: `SearchResults`, `StaticResults`, `IndexerProgress`, `Stats`, `Help` |
| `plugin/commands/find.md` | `/engram:find` slash command (runs `engram recall $ARGUMENTS --static`) |
| `plugin/scripts/install.js` | Debug/release installer — manages `~/.claude/plugins/installed_plugins.json` |

## Database

SQLite at `~/.engram/index.db` (override with `ENGRAM_DIR` env var):
- `sessions` — id, cwd, title, summary, tags (JSON), turn_count, indexed_at, transcript_path
- `vec_sessions` — sqlite-vec virtual table, `float[768]` embedding, session_id metadata column

## Testing

Vitest with @vitest/coverage-v8. Three suites:

| Suite | What it tests |
|-------|---------------|
| `tests/unit/` | Pure logic: parseTranscript, buildDigest, resolveCwd, formatRelativeDate, formatScore, renderResults, runCLI |
| `tests/integration/` | Real SQLite+sqlite-vec in temp dir. indexSession, indexAll (accepts `projectsDir` param), KNN search, CLI subprocess, e2e flow |
| `tests/plugin/` | Manifest validation, directory structure, hook config, hook script stdin handling, command validation |

Integration tests set `ENGRAM_DIR` to a temp dir. Heavy deps (`claude -p`, `@huggingface/transformers`) are mocked. Real SQLite+sqlite-vec is used.

## Debugging

Indexer logs go to stderr and are captured by the hook script:

```
~/.engram/indexer.log       # release install
~/.engram-debug/indexer.log # debug install
```

The hook auto-detects the flavor by checking whether `CLAUDE_PLUGIN_ROOT` resolves to a symlink (debug) or a copied directory (release). To tail logs live:

```bash
tail -f ~/.engram-debug/indexer.log
```

## Key Design Decisions

- **sqlite-vec** — zero infrastructure, ships in plugin, single .db file
- **Local ONNX embeddings** — Xenova/gte-base via @huggingface/transformers v3, nothing leaves machine
- **`claude -p --model haiku`** — summarization with zero config, uses existing Claude Code auth
- **Async SessionEnd hook** — zero latency to user, receives session_id + transcript_path
- **Force re-index on hook** — handles resumed sessions (transcript grows over time)
- **`ENGRAM_DIR` env override** — test isolation without touching ~/.engram
- **`projectsDir` param on indexAll** — testable bulk indexer without mocking homedir()
- **`--static` flag** — non-interactive output mode for `/engram:find` slash command (no TTY input)
- **KNN over-fetch** — search retrieves 2× the requested limit then filters in JS; guards against low-quality matches at the sqlite-vec layer bloating results
- **WAL journal mode** — SQLite opened with `PRAGMA journal_mode=WAL` so the async indexer hook can write while a search query is concurrently reading
