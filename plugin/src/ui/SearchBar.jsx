// src/ui/SearchBar.jsx
// Unified search bar with query text + date filter picker.
// In search mode: Tab switches focus between query and date.
// focus='query': typing edits at cursor, ←→ moves cursor
// focus='date': ←→ cycles date presets

import React from 'react';
import { Box, Text } from 'ink';

export default function SearchBar({
  query,
  cursorPos = 0,
  isEditing = false,
  focus = 'query',    // 'query' | 'date'
  dateLabel = '',
  loading = false,
}) {
  const queryFocused = isEditing && focus === 'query';
  const dateFocused = isEditing && focus === 'date';

  // Split query at cursor position for rendering
  const beforeCursor = query.slice(0, cursorPos);
  const afterCursor = query.slice(cursorPos);

  return (
    <Box
      borderStyle="round"
      borderColor={isEditing ? 'cyan' : undefined}
      paddingLeft={1}
      paddingRight={1}
      marginBottom={1}
    >
      {/* Query section */}
      <Text color="cyan" bold>{'› '}</Text>
      {queryFocused ? (
        <Text>
          <Text color="white">{beforeCursor}</Text>
          <Text backgroundColor="cyan" color="black">{afterCursor[0] || ' '}</Text>
          <Text color="white">{afterCursor.slice(1)}</Text>
        </Text>
      ) : (
        <Text color={isEditing ? undefined : 'white'} dimColor={dateFocused}>{query}</Text>
      )}

      <Box flexGrow={1} />

      {/* Date / status section */}
      {loading ? (
        <Text color="yellow">searching…</Text>
      ) : isEditing ? (
        <Box gap={1}>
          <Text dimColor={queryFocused} color={dateFocused ? 'cyan' : undefined} bold={dateFocused}>
            {dateFocused ? '◀ ' : ''}{dateLabel}{dateFocused ? ' ▶' : ''}
          </Text>
          <Text dimColor>Tab switch · Enter search</Text>
        </Box>
      ) : (
        <Box gap={2}>
          {dateLabel !== 'All time' && <Text dimColor>{dateLabel}</Text>}
          <Text dimColor>/ to search</Text>
        </Box>
      )}
    </Box>
  );
}
