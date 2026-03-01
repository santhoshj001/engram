// src/ui/Header.jsx
// Terminal header with macOS-style dots, breadcrumb, title, and subtitle.

import React from 'react';
import { Box, Text } from 'ink';

export default function Header() {
  return (
    <Box flexDirection="column" marginBottom={1}>
      {/* macOS-style traffic light dots + breadcrumb */}
      <Box>
        <Text color="red">● </Text>
        <Text color="yellow">● </Text>
        <Text color="green">● </Text>
        <Text dimColor> claude-code · session-search</Text>
      </Box>

      {/* Empty line for breathing room */}
      <Text> </Text>

      {/* Big title */}
      <Text bold>
        {'  Find any session by '}
        <Text color="cyan">meaning</Text>
      </Text>

      {/* Subtitle */}
      <Text dimColor>{'  Search across past Claude Code sessions using natural language.'}</Text>
    </Box>
  );
}
