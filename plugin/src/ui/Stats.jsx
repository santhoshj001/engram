// src/ui/Stats.jsx
// Styled stats table for the engram index.

import React from 'react';
import { Box, Text } from 'ink';

export default function Stats({ count, lastIndexed, dbPath }) {
  const lastIndexedStr = lastIndexed
    ? (lastIndexed instanceof Date ? lastIndexed.toLocaleString() : new Date(lastIndexed).toLocaleString())
    : 'never';

  return (
    <Box flexDirection="column" marginTop={1} marginBottom={1}>
      <Box marginBottom={1}>
        <Text bold color="cyan">  Engram Index</Text>
      </Box>

      <Box borderStyle="round" flexDirection="column" paddingLeft={2} paddingRight={2}>
        <Box justifyContent="space-between" marginTop={0}>
          <Text dimColor>Sessions indexed</Text>
          <Text bold color="cyan">{String(count ?? 0)}</Text>
        </Box>

        <Box justifyContent="space-between">
          <Text dimColor>Last indexed    </Text>
          <Text>{lastIndexedStr}</Text>
        </Box>

        <Box justifyContent="space-between">
          <Text dimColor>Database        </Text>
          <Text dimColor>{dbPath || '~/.engram/index.db'}</Text>
        </Box>
      </Box>
    </Box>
  );
}
