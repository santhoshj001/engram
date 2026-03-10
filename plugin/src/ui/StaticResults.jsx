// src/ui/StaticResults.jsx
// Non-interactive result renderer for --static mode.
// Renders all results as cards in a single frame, then exits.
// No useInput, no useState for navigation — pure render-and-exit.

import React from 'react';
import { Box, Text } from 'ink';
import Header from './Header.jsx';
import ResultCard from './ResultCard.jsx';

export default function StaticResults({ results, query }) {
  return (
    <Box flexDirection="column" width="100%">
      <Header />

      {results.length === 0 ? (
        <Box marginTop={1} marginBottom={1}>
          <Text dimColor>
            {`  No sessions found matching "${query}"`}
          </Text>
        </Box>
      ) : (
        <>
          <Box marginBottom={1}>
            <Text>
              <Text bold color="cyan">{results.length}</Text>
              <Text dimColor>{` sessions matched "`}</Text>
              <Text>{query}</Text>
              <Text dimColor>{`"`}</Text>
            </Text>
          </Box>

          {results.map((result, i) => (
            <ResultCard
              key={result.id}
              result={result}
              index={i}
              isSelected={i === 0}
            />
          ))}
        </>
      )}

      <Box marginTop={0}>
        <Text dimColor>Resume a session: </Text>
        <Text color="cyan" bold>claude --resume {'<session-id>'}</Text>
      </Box>
    </Box>
  );
}
