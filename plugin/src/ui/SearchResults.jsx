// src/ui/SearchResults.jsx
// Full search results view: header, search bar, match count, result cards.

import React from 'react';
import { Box, Text } from 'ink';
import Header from './Header.jsx';
import SearchBar from './SearchBar.jsx';
import ResultCard from './ResultCard.jsx';

export default function SearchResults({ results, query }) {
  return (
    <Box flexDirection="column" width="100%">
      <Header />
      <SearchBar query={query} />

      {results.length === 0 ? (
        <Box marginTop={1} marginBottom={1}>
          <Text dimColor>{`  No sessions found matching "${query}"`}</Text>
        </Box>
      ) : (
        <>
          <Box marginBottom={1}>
            <Text>
              <Text bold color="cyan">{results.length}</Text>
              <Text dimColor>{` sessions matched "`}</Text>
              <Text>{query}</Text>
              <Text dimColor>{`"`}</Text>
              <Text dimColor>{'          sorted by relevance'}</Text>
            </Text>
          </Box>

          {results.map((result, index) => (
            <ResultCard key={result.id} result={result} index={index} />
          ))}
        </>
      )}
    </Box>
  );
}
