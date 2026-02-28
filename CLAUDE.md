# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**Engram** is a Claude Code plugin that provides semantic memory search over past sessions. Sessions are auto-indexed at end via a `SessionEnd` hook. Users search with `engram recall "query"` or `/engram:find "query"`.

## Quick Reference

```bash
cd plugin
npm install               # install deps
npm test                  # run all 90 tests
npm run test:unit         # unit tests only
npm run test:integration  # integration tests only
npx vitest run --coverage # coverage report
```

No build step. Pure ES6 modules (Node.js >= 18).

## Architecture

```
SessionEnd hook -> hooks/session-end.sh (async)
    -> scripts/indexer.js --session-id --transcript --cwd
        -> parse JSONL transcript
        -> summarize via claude -p --model haiku
        -> embed via local ONNX (Xenova/gte-base, 768-dim)
        -> store in ~/.engram/index.db (SQLite + sqlite-vec)

engram recall "query" -> bin/engram.js -> scripts/search.js
    -> embed query -> KNN search on vec_sessions -> ranked results
```

## Key Files

| File | Purpose |
|------|---------|
| `plugin/bin/engram.js` | CLI entry point — `runCLI()` routes recall/index/stats |
| `plugin/scripts/db.js` | SQLite + sqlite-vec schema, queries. `ENGRAM_DIR` env var overrides DB location |
| `plugin/scripts/indexer.js` | `parseTranscript`, `buildDigest`, `resolveCwd`, `indexSession`, `indexAll` |
| `plugin/scripts/search.js` | `formatRelativeDate`, `formatScore`, `renderResults`, `runSearch` |
| `plugin/hooks/session-end.sh` | SessionEnd hook — reads JSON from stdin, calls indexer |
| `plugin/hooks/hooks.json` | Hook config (SessionEnd, async, uses `${CLAUDE_PLUGIN_ROOT}`) |
| `plugin/skills/find/SKILL.md` | `/engram:find` skill definition |
| `plugin/.claude-plugin/plugin.json` | Plugin manifest |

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
| `tests/plugin/` | Manifest validation, directory structure, hook config, hook script stdin handling, skill frontmatter |

Integration tests set `ENGRAM_DIR` to a temp dir. Heavy deps (`claude -p`, `@huggingface/transformers`) are mocked. Real SQLite+sqlite-vec is used.

## Key Design Decisions

- **sqlite-vec** — zero infrastructure, ships in plugin, single .db file
- **Local ONNX embeddings** — Xenova/gte-base via @huggingface/transformers v3, nothing leaves machine
- **`claude -p --model haiku`** — summarization with zero config, uses existing Claude Code auth
- **Async SessionEnd hook** — zero latency to user, receives session_id + transcript_path
- **Force re-index on hook** — handles resumed sessions (transcript grows over time)
- **`ENGRAM_DIR` env override** — test isolation without touching ~/.engram
- **`projectsDir` param on indexAll** — testable bulk indexer without mocking homedir()
