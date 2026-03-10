# Engram — Roadmap

## Phase 1: Get It Working — Complete

End-to-end flow works: session ends, hook fires, transcript indexed, `engram recall` returns results. Validated manually and with 98 automated tests (84% coverage).

## Phase 2: Ship It — In Progress

- [ ] Rate limiting for bulk index with `claude -p`
- [ ] First-run UX (empty DB message, setup guide)
- [ ] Cross-platform validation (macOS + Linux)
- [x] README for installation and usage
- [x] Plugin manifest with full metadata
- [x] LICENSE file
- [x] .gitignore
- [x] llms.txt for AI discoverability
- [x] Ink/React TUI for search, index, stats, and help

## Phase 3: Polish

- `--since` and `--project` filters
- FTS5 hybrid search (keyword + semantic)
- Config file for power users
- Multi-backend embeddings

## Known Risks

| Risk | Mitigation |
|------|------------|
| JSONL transcript format changes | Parser skips unknown lines gracefully |
| SessionEnd hook stops firing | `engram index` is the manual fallback |
| Embedding model cold start (2-5s) | Async hook hides latency. Search waits once per session |
| `better-sqlite3` compile fails | Prebuilds for macOS/Linux. Other platforms unsupported |
