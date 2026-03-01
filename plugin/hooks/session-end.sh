#!/usr/bin/env bash
# hooks/session-end.sh
# Triggered by Claude Code SessionEnd hook (async).
# Receives JSON payload via stdin containing session_id, transcript_path, cwd.

# Bail if required tools are missing
command -v jq >/dev/null 2>&1 || exit 0
command -v node >/dev/null 2>&1 || exit 0

INPUT=$(cat)

TRANSCRIPT_PATH=$(echo "$INPUT" | jq -r '.transcript_path // empty')
SESSION_ID=$(echo "$INPUT" | jq -r '.session_id // empty')
CWD=$(echo "$INPUT" | jq -r '.cwd // empty')

# Bail if we don't have what we need
if [ -z "$TRANSCRIPT_PATH" ] || [ -z "$SESSION_ID" ]; then
  exit 0
fi

# Bail if transcript file doesn't exist yet
if [ ! -f "$TRANSCRIPT_PATH" ]; then
  exit 0
fi

# Validate CLAUDE_PLUGIN_ROOT is set and points to a real directory
if [ -z "${CLAUDE_PLUGIN_ROOT}" ] || [ ! -d "${CLAUDE_PLUGIN_ROOT}" ]; then
  exit 0
fi

# Auto-detect build flavor from install path.
# Debug builds live at .../engram-local/engram/debug (symlinked from source).
# Release builds live at .../engram-local/engram/release.
# If ENGRAM_DIR is already set externally, that takes precedence.
if [ -z "${ENGRAM_DIR}" ]; then
  if echo "${CLAUDE_PLUGIN_ROOT}" | grep -q "/engram-local/engram/debug"; then
    export ENGRAM_DIR="${HOME}/.engram-debug"
  else
    export ENGRAM_DIR="${HOME}/.engram"
  fi
fi

LOG_DIR="${ENGRAM_DIR}"
mkdir -p "$LOG_DIR"

# Run indexer — hook is already async, no need for &
node "${CLAUDE_PLUGIN_ROOT}/scripts/indexer.js" \
  --session-id "$SESSION_ID" \
  --transcript "$TRANSCRIPT_PATH" \
  --cwd "$CWD" \
  >> "$LOG_DIR/indexer.log" 2>&1

exit 0
