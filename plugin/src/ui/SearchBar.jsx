// src/ui/SearchBar.jsx
// Rounded bordered search box displaying the current query.

import React from 'react';
import { Box, Text } from 'ink';

export default function SearchBar({ query }) {
  return (
    <Box
      borderStyle="round"
      paddingLeft={1}
      paddingRight={1}
      marginBottom={1}
    >
      <Text color="cyan" bold>{'› '}</Text>
      <Text>{query}</Text>
      <Box flexGrow={1} />
      <Text dimColor>{'× ─ search ─'}</Text>
    </Box>
  );
}
