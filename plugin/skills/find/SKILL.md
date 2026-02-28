---
name: find
description: Search past Claude Code sessions by meaning. Use when asked to find, search, recall, or look up a previous session.
---

Search Engram for sessions matching: $ARGUMENTS

!`node ${CLAUDE_PLUGIN_ROOT}/scripts/search.js --query "$ARGUMENTS"`

Review the results above. If the user wants to resume a session, run:
`claude --resume <session-id>`
