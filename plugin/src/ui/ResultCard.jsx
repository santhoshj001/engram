// src/ui/ResultCard.jsx
// Individual session result card with score bar, colored tags, and metadata.

import React from 'react';
import { Box, Text } from 'ink';
import { formatScore, formatRelativeDate } from '../../scripts/search.js';

// 6-color palette matching the reference design:
// cyan (#00ccff), green (#00e87a), amber (#ffb700→yellow),
// purple (#b464ff→magenta), pink (#ff6482→red), emerald (#50c878→blue)
const TAG_COLORS = ['cyan', 'green', 'yellow', 'magenta', 'red', 'blue'];

function tagColor(tag) {
  let h = 0;
  for (const c of tag) h = (h * 31 + c.charCodeAt(0)) & 0xff;
  return TAG_COLORS[h % TAG_COLORS.length];
}

// Score thresholds from reference design:
// >90% → green, >75% → cyan, >60% → yellow/amber, else → gray
function scoreColor(score) {
  if (score >= 90) return 'green';
  if (score >= 75) return 'cyan';
  if (score >= 60) return 'yellow';
  return 'gray';
}

function ScoreBar({ score }) {
  const TOTAL = 12;
  const filled = Math.round((score / 100) * TOTAL);
  const empty = TOTAL - filled;
  const color = scoreColor(score);
  return <Text bold color={color}>{'█'.repeat(filled)}{'░'.repeat(empty)} {score}%</Text>;
}

export default function ResultCard({ result, index }) {
  const score = formatScore(result.distance);
  const date = formatRelativeDate(result.indexed_at);
  const sessId = 'sess_' + result.id.slice(0, 8);
  const isBest = index === 0;
  // Border color: green for best match, then follows score tier (left accent bar equivalent)
  const borderColor = isBest ? 'green' : scoreColor(score);

  let parsedTags = [];
  try {
    parsedTags = result.tags ? JSON.parse(result.tags) : [];
  } catch {
    parsedTags = [];
  }
  // Show max 5 tags, truncate long names — long names wrap at hyphens in Ink
  const visibleTags = parsedTags.slice(0, 5).map(t => t.length > 15 ? t.slice(0, 14) + '…' : t);

  return (
    <Box
      borderStyle="round"
      borderColor={borderColor}
      flexDirection="column"
      marginBottom={1}
      paddingLeft={1}
      paddingRight={1}
      width="100%"
    >
      {/* Row 1: session ID + BEST MATCH badge | score bar */}
      <Box justifyContent="space-between">
        <Box gap={1}>
          <Text dimColor>{sessId}</Text>
          {isBest && (
            <Text backgroundColor="green" color="black" bold>{' ★ BEST MATCH '}</Text>
          )}
        </Box>
        <ScoreBar score={score} />
      </Box>

      {/* Row 2: title (bold+underline) | date (dim) */}
      <Box justifyContent="space-between">
        <Text bold underline color="white" wrap="truncate">{result.title || '(untitled)'}</Text>
        <Text dimColor>{'  '}{date}</Text>
      </Box>

      {/* Row 3: summary — dimmed, wraps naturally */}
      {result.summary ? (
        <Text dimColor>{result.summary}</Text>
      ) : null}

      {/* Row 4: tags — colored text chips, single line */}
      {visibleTags.length > 0 && (
        <Box gap={1} marginTop={1} overflowX="hidden">
          {visibleTags.map((tag) => {
            const color = tagColor(tag);
            return (
              <Text key={tag} color={color}>{`#${tag}`}</Text>
            );
          })}
        </Box>
      )}

      {/* Row 5: turns (dim) | resume button (cyan border) */}
      <Box justifyContent="space-between" marginTop={0}>
        <Text dimColor>{result.turn_count} turns</Text>
        {result.transcript_exists ? (
          <Box borderStyle="round" borderColor="cyan" paddingLeft={1} paddingRight={1}>
            <Text color="cyan">resume →</Text>
          </Box>
        ) : null}
      </Box>
    </Box>
  );
}
