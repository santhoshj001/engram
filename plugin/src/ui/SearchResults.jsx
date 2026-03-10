// src/ui/SearchResults.jsx
// Interactive search results with unified search mode.
//
// Modes:
//   navigate: ↑↓ move selection, Enter resumes, q quits, / opens search
//   search:   Tab switches focus between query text and date picker
//             query focus: type to edit, backspace to delete
//             date focus:  ←→ cycles presets
//             Enter runs search with both query + date, Esc cancels
//
// Windowed viewport: only renders MAX_VISIBLE results, scrolls with selection.

import React, { useState, useCallback } from 'react';
import { Box, Text, useInput } from 'ink';
import Header from './Header.jsx';
import SearchBar from './SearchBar.jsx';
import ResultCard from './ResultCard.jsx';

const MAX_VISIBLE = 4;

const DATE_FILTERS = [
  { label: 'All time', days: null },
  { label: '1 year',   days: 365 },
  { label: '6 months', days: 180 },
  { label: '90 days',  days: 90 },
  { label: '30 days',  days: 30 },
  { label: '14 days',  days: 14 },
  { label: '7 days',   days: 7 },
  { label: '3 days',   days: 3 },
  { label: 'Today',    days: 1 },
];

function daysToTimestamp(days) {
  if (days == null) return undefined;
  return Math.floor((Date.now() - days * 86400000) / 1000);
}

export default function SearchResults({
  initialResults,
  initialQuery,
  onSearch,
  onSelect,
  onQuit,
}) {
  const [mode, setMode] = useState('navigate'); // 'navigate' | 'search'
  const [searchFocus, setSearchFocus] = useState('query'); // 'query' | 'date'
  const [results, setResults] = useState(initialResults);
  const [query, setQuery] = useState(initialQuery);
  const [queryBuffer, setQueryBuffer] = useState(initialQuery);
  const [cursorPos, setCursorPos] = useState(initialQuery.length);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [scrollOffset, setScrollOffset] = useState(0);
  const [loading, setLoading] = useState(false);
  const [filterIndex, setFilterIndex] = useState(0);
  const [pendingFilterIndex, setPendingFilterIndex] = useState(0);

  const resetScroll = useCallback(() => {
    setSelectedIndex(0);
    setScrollOffset(0);
  }, []);

  const executeSearch = useCallback(async (q, fIdx) => {
    if (!q.trim() || !onSearch) return;
    const fi = fIdx ?? pendingFilterIndex;
    setLoading(true);
    try {
      const afterTs = daysToTimestamp(DATE_FILTERS[fi].days);
      const newResults = await onSearch(q.trim(), afterTs);
      setResults(newResults);
      setQuery(q.trim());
      setFilterIndex(fi);
      resetScroll();
    } finally {
      setLoading(false);
      setMode('navigate');
    }
  }, [onSearch, pendingFilterIndex, resetScroll]);

  const moveSelection = useCallback((delta) => {
    setSelectedIndex(prev => {
      const next = Math.max(0, Math.min(results.length - 1, prev + delta));
      setScrollOffset(offset => {
        if (next < offset) return next;
        if (next >= offset + MAX_VISIBLE) return next - MAX_VISIBLE + 1;
        return offset;
      });
      return next;
    });
  }, [results.length]);

  useInput((input, key) => {
    if (loading) return;

    if (mode === 'search') {
      // Tab switches focus between query and date
      if (key.tab) {
        setSearchFocus(f => f === 'query' ? 'date' : 'query');
        return;
      }
      if (key.return) {
        executeSearch(queryBuffer, pendingFilterIndex);
        return;
      }
      if (key.escape) {
        setQueryBuffer(query);
        setPendingFilterIndex(filterIndex);
        setMode('navigate');
        return;
      }

      if (searchFocus === 'query') {
        if (key.leftArrow) {
          setCursorPos(p => Math.max(0, p - 1));
        } else if (key.rightArrow) {
          setCursorPos(p => Math.min(queryBuffer.length, p + 1));
        } else if (key.backspace || key.delete) {
          setCursorPos(p => {
            if (p === 0) return 0;
            setQueryBuffer(b => b.slice(0, p - 1) + b.slice(p));
            return p - 1;
          });
        } else if (input && !key.ctrl && !key.meta) {
          setCursorPos(p => {
            setQueryBuffer(b => b.slice(0, p) + input + b.slice(p));
            return p + input.length;
          });
        }
      } else {
        // date focus: ←→ cycles presets
        if (key.leftArrow || input === '[') {
          setPendingFilterIndex(i => Math.max(0, i - 1));
        } else if (key.rightArrow || input === ']') {
          setPendingFilterIndex(i => Math.min(DATE_FILTERS.length - 1, i + 1));
        }
      }
      return;
    }

    // navigate mode
    if (input === '/') {
      setMode('search');
      setSearchFocus('query');
      setQueryBuffer(query);
      setCursorPos(query.length);
      setPendingFilterIndex(filterIndex);
    } else if (results.length > 0 && (key.upArrow || input === 'k')) {
      moveSelection(-1);
    } else if (results.length > 0 && (key.downArrow || input === 'j')) {
      moveSelection(1);
    } else if (key.return && results.length > 0) {
      onSelect?.(results[selectedIndex]);
    } else if (input === 'q' || key.escape) {
      onQuit?.();
    }
  });

  const displayQuery = mode === 'search' ? queryBuffer : query;
  const displayFilterIndex = mode === 'search' ? pendingFilterIndex : filterIndex;
  const activeFilter = DATE_FILTERS[displayFilterIndex];

  // Compute visible window
  const visibleResults = results.slice(scrollOffset, scrollOffset + MAX_VISIBLE);
  const hasMore = results.length > MAX_VISIBLE;
  const canScrollUp = scrollOffset > 0;
  const canScrollDown = scrollOffset + MAX_VISIBLE < results.length;

  return (
    <Box flexDirection="column" width="100%">
      <Header />
      <SearchBar
        query={displayQuery}
        cursorPos={cursorPos}
        isEditing={mode === 'search'}
        focus={searchFocus}
        dateLabel={activeFilter.label}
        loading={loading}
      />

      {results.length === 0 ? (
        <Box marginTop={1} marginBottom={1}>
          <Text dimColor>
            {`  No sessions found matching "${query}"`}
            {activeFilter.days != null ? ` within ${activeFilter.label.toLowerCase()}` : ''}
          </Text>
        </Box>
      ) : (
        <>
          <Box marginBottom={1} justifyContent="space-between">
            <Text>
              <Text bold color="cyan">{results.length}</Text>
              <Text dimColor>{` sessions matched "`}</Text>
              <Text>{query}</Text>
              <Text dimColor>{`"`}</Text>
              {activeFilter.days != null && (
                <Text dimColor>{` · ${activeFilter.label}`}</Text>
              )}
            </Text>
            <Text dimColor>{selectedIndex + 1}<Text color="cyan">/</Text>{results.length}</Text>
          </Box>

          {/* Scroll-up indicator */}
          {hasMore && (
            <Box justifyContent="center">
              <Text dimColor>{canScrollUp ? '  ↑ more results above' : ''}</Text>
            </Box>
          )}

          {visibleResults.map((result, i) => (
            <ResultCard
              key={result.id}
              result={result}
              index={scrollOffset + i}
              isSelected={scrollOffset + i === selectedIndex}
            />
          ))}

          {/* Scroll-down indicator */}
          {hasMore && (
            <Box justifyContent="center">
              <Text dimColor>{canScrollDown ? '  ↓ more results below' : ''}</Text>
            </Box>
          )}
        </>
      )}

      <Box marginTop={0} gap={2}>
        <Text>
          <Text color="cyan" bold>/</Text>
          <Text dimColor> search</Text>
        </Text>
        <Text>
          <Text color="cyan" bold>↑↓</Text>
          <Text dimColor> navigate</Text>
        </Text>
        <Text>
          <Text color="cyan" bold>Enter</Text>
          <Text dimColor> resume</Text>
        </Text>
        <Text>
          <Text color="cyan" bold>q</Text>
          <Text dimColor> quit</Text>
        </Text>
      </Box>
    </Box>
  );
}
