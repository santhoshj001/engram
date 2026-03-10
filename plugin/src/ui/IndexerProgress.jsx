// src/ui/IndexerProgress.jsx
// Live indexer progress with Static + spinner for completed/skipped items.

import React, { useState, useEffect } from 'react';
import { Box, Text, Static } from 'ink';

const SPINNER_FRAMES = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];

export default function IndexerProgress({ emitter }) {
  const [completedItems, setCompletedItems] = useState([]);
  const [currentItem, setCurrentItem] = useState(null);
  const [done, setDone] = useState(null);
  const [spinnerFrame, setSpinnerFrame] = useState(0);

  useEffect(() => {
    const onProgress = (event) => {
      if (event.type === 'indexed') {
        setCompletedItems((prev) => [
          ...prev,
          { key: `${event.sessionId}-${Date.now()}`, type: 'indexed', sessionId: event.sessionId, title: event.title },
        ]);
        setCurrentItem(null);
      } else if (event.type === 'skipped') {
        setCompletedItems((prev) => [
          ...prev,
          { key: `${event.sessionId}-${Date.now()}`, type: 'skipped', sessionId: event.sessionId },
        ]);
        setCurrentItem(null);
      } else if (event.type === 'error') {
        setCompletedItems((prev) => [
          ...prev,
          { key: `${event.sessionId}-${Date.now()}`, type: 'error', sessionId: event.sessionId, error: event.error },
        ]);
        setCurrentItem(null);
      } else if (event.type === 'indexing') {
        setCurrentItem(event.sessionId);
      } else if (event.type === 'done') {
        setDone(event);
        setCurrentItem(null);
      }
    };

    emitter.on('progress', onProgress);
    return () => {
      emitter.off('progress', onProgress);
    };
  }, [emitter]);

  // Spinner animation
  useEffect(() => {
    if (done) return;
    const timer = setInterval(() => {
      setSpinnerFrame((f) => (f + 1) % SPINNER_FRAMES.length);
    }, 80);
    return () => clearInterval(timer);
  }, [done]);

  return (
    <Box flexDirection="column">
      <Static items={completedItems}>
        {(item) => (
          <Box key={item.key}>
            {item.type === 'indexed' ? (
              <Text>
                <Text color="green">{'  ✓ '}</Text>
                <Text dimColor>{item.sessionId}</Text>
                {item.title ? <Text>{`  ${item.title}`}</Text> : null}
              </Text>
            ) : item.type === 'error' ? (
              <Text>
                <Text color="red">{'  ✗ '}</Text>
                <Text dimColor>{item.sessionId}</Text>
                <Text color="red">{`  ${item.error}`}</Text>
              </Text>
            ) : (
              <Text>
                <Text color="yellow">{'  – '}</Text>
                <Text dimColor>{item.sessionId}</Text>
                <Text dimColor>{'  (skipped)'}</Text>
              </Text>
            )}
          </Box>
        )}
      </Static>

      {done ? (
        <Box marginTop={1}>
          <Text>
            <Text color="green" bold>{'  Done: '}</Text>
            <Text bold>{done.indexed}</Text>
            <Text dimColor>{' new · '}</Text>
            <Text bold>{done.skipped}</Text>
            <Text dimColor>{' skipped · '}</Text>
            <Text bold>{done.total}</Text>
            <Text dimColor>{' total'}</Text>
          </Text>
        </Box>
      ) : currentItem ? (
        <Box>
          <Text color="cyan">{`  ${SPINNER_FRAMES[spinnerFrame]} `}</Text>
          <Text dimColor>{currentItem}</Text>
        </Box>
      ) : (
        <Box>
          <Text color="cyan">{`  ${SPINNER_FRAMES[spinnerFrame]} `}</Text>
          <Text dimColor>{'indexing...'}</Text>
        </Box>
      )}
    </Box>
  );
}
