// src/ui/Help.jsx
// Static help text showing available commands and examples.

import React from 'react';
import { Box, Text } from 'ink';

export default function Help() {
  return (
    <Box flexDirection="column" marginTop={1} marginBottom={1}>
      <Box marginBottom={1}>
        <Text bold color="cyan">  Engram — Session Memory for Claude Code</Text>
      </Box>

      <Box flexDirection="column" paddingLeft={2}>
        {/* Commands section */}
        <Text bold>Commands</Text>

        <Box marginTop={1} flexDirection="column">
          <Box>
            <Text bold color="cyan">  engram recall </Text>
            <Text dimColor>&lt;query&gt;</Text>
          </Box>
          <Text dimColor>    Search sessions by natural language meaning.</Text>
          <Text dimColor>    {'Example: '}<Text>engram recall "redis caching strategy"</Text></Text>
        </Box>

        <Box marginTop={1} flexDirection="column">
          <Box>
            <Text bold color="cyan">  engram index</Text>
          </Box>
          <Text dimColor>    Re-index all past sessions from ~/.claude/projects/.</Text>
          <Text dimColor>    {'Example: '}<Text>engram index</Text></Text>
        </Box>

        <Box marginTop={1} flexDirection="column">
          <Box>
            <Text bold color="cyan">  engram stats</Text>
          </Box>
          <Text dimColor>    Show index statistics (count, last indexed, DB path).</Text>
          <Text dimColor>    {'Example: '}<Text>engram stats</Text></Text>
        </Box>

        <Box marginTop={1} flexDirection="column">
          <Box>
            <Text bold color="cyan">  engram help</Text>
          </Box>
          <Text dimColor>    Show this help message.</Text>
        </Box>

        {/* Command section */}
        <Box marginTop={1} flexDirection="column">
          <Text bold>Command</Text>
          <Box marginTop={0}>
            <Text bold color="cyan">  /engram:find </Text>
            <Text dimColor>&lt;query&gt;</Text>
          </Box>
          <Text dimColor>    Use the slash command to search sessions interactively.</Text>
          <Text dimColor>    {'Example: '}<Text>/engram:find "laptop setup"</Text></Text>
        </Box>
      </Box>
    </Box>
  );
}
