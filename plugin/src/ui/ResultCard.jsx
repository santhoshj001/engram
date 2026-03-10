// src/ui/ResultCard.jsx
// Individual session result card with colored tags and metadata.
// Supports isSelected prop for interactive navigation highlighting.

import React from 'react';
import { Box, Text } from 'ink';
import { formatRelativeDate } from '../../scripts/search.js';

// 6-color palette matching the reference design:
// cyan (#00ccff), green (#00e87a), amber (#ffb700→yellow),
// purple (#b464ff→magenta), pink (#ff6482→red), emerald (#50c878→blue)
const TAG_COLORS = ['cyan', 'green', 'yellow', 'magenta', 'red', 'blue'];

function tagColor(tag) {
  let h = 0;
  for (const c of tag) h = (h * 31 + c.charCodeAt(0)) & 0xff;
  return TAG_COLORS[h % TAG_COLORS.length];
}

export default function ResultCard({ result, index, isSelected = false }) {
  const date = formatRelativeDate(result.indexed_at);
  const isBest = index === 0;
  const dim = !isSelected;

  // Border: selected gets bright cyan, others dark
  const borderColor = isSelected ? 'cyan' : isBest ? '#555555' : '#333333';

  let parsedTags = [];
  try {
    parsedTags = result.tags ? JSON.parse(result.tags) : [];
  } catch {
    parsedTags = [];
  }
  // Show max 5 tags, truncate long names
  const visibleTags = parsedTags.slice(0, 5).map(t => t.length > 15 ? t.slice(0, 14) + '…' : t);

  return (
    <Box flexDirection="row" marginBottom={1}>
      {/* Selection indicator — left gutter */}
      <Box width={2} flexShrink={0}>
        <Text color="cyan" bold>{isSelected ? '▸ ' : '  '}</Text>
      </Box>

      {/* Card body */}
      <Box
        borderStyle="round"
        borderColor={borderColor}
        flexDirection="column"
        paddingLeft={1}
        paddingRight={1}
        flexGrow={1}
      >
        {/* Row 1: title + BEST MATCH badge | date */}
        <Box justifyContent="space-between">
          <Box gap={1}>
            <Text bold={isSelected} underline={isSelected} color={isSelected ? 'cyan' : 'white'} dimColor={dim} wrap="truncate">
              {result.title || '(untitled)'}
            </Text>
            {isBest && (
              <Text backgroundColor={isSelected ? 'green' : 'gray'} color="black" bold>{' ★ BEST MATCH '}</Text>
            )}
          </Box>
          <Text dimColor>{date}</Text>
        </Box>

        {/* Row 2: summary */}
        {result.summary ? (
          <Box marginTop={1}>
            <Text dimColor={dim} color={isSelected ? 'white' : undefined}>{result.summary}</Text>
          </Box>
        ) : null}

        {/* Row 3: tag chips | session ID + turns + action hint */}
        <Box justifyContent="space-between" marginTop={1}>
          <Box gap={1} overflowX="hidden">
            {visibleTags.map((tag) => {
              const color = dim ? 'gray' : tagColor(tag);
              return (
                <Text key={tag} color={color}>{'['}{tag}{']'}</Text>
              );
            })}
          </Box>
          <Box gap={2}>
            <Text dimColor>{result.id}</Text>
            <Text dimColor>{result.turn_count} turns</Text>
            {isSelected && result.transcript_exists ? (
              <Text color="cyan" bold>{'Enter ↵'}</Text>
            ) : null}
          </Box>
        </Box>
      </Box>
    </Box>
  );
}
