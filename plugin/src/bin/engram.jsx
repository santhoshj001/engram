#!/usr/bin/env node
// src/bin/engram.jsx
// Ink-based CLI entry point for the `engram` command.
// Compiled by esbuild to dist/engram.js — this is the installed binary.
//
// Usage:
//   engram recall "..."        → semantic search (renders SearchResults)
//   engram index [--all]       → bulk-index sessions (renders IndexerProgress)
//   engram stats               → show index statistics (renders Stats)
//   engram help / <unknown>    → show help (renders Help)

import React from 'react';
import { render } from 'ink';
import { EventEmitter } from 'events';
import { parseArgs } from 'util';

import SearchResults from '../ui/SearchResults.jsx';
import StaticResults from '../ui/StaticResults.jsx';
import IndexerProgress from '../ui/IndexerProgress.jsx';
import Stats from '../ui/Stats.jsx';
import Help from '../ui/Help.jsx';

const MAX_SEARCH_LIMIT = 100;

const { positionals, values: flags } = parseArgs({
  allowPositionals: true,
  options: {
    all:    { type: 'boolean', default: false },
    static: { type: 'boolean', default: false },
    limit:  { type: 'string',  default: '10' },
  },
  strict: false,
});

const command = positionals[0];
const args = positionals.slice(1);

switch (command) {
  case 'recall': {
    const queryString = args.join(' ');
    if (!queryString) {
      console.error('Usage: engram recall "your search query"');
      process.exit(1);
    }
    const { runSearch } = await import('../../scripts/search.js');
    const limit = Math.min(Math.max(1, parseInt(flags.limit ?? '5') || 5), MAX_SEARCH_LIMIT);
    const { results, query } = await runSearch(queryString, limit);

    if (flags.static) {
      // Static render: show results once and exit (no TTY input needed)
      const { unmount } = render(<StaticResults results={results} query={query} />);
      unmount();
    } else {
      // Interactive mode: full TUI with navigation
      const { waitUntilExit, unmount } = render(
        <SearchResults
          initialResults={results}
          initialQuery={query}
          onSearch={async (q, afterTimestamp) => {
            const res = await runSearch(q, limit, { afterTimestamp });
            return res.results;
          }}
          onSelect={(result) => {
            unmount();
            console.log(`\nTo resume this session:\n  claude --resume ${result.id}\n`);
          }}
          onQuit={() => {
            unmount();
          }}
        />
      );
      await waitUntilExit();
    }
    break;
  }

  case 'index': {
    const { runIndexAll } = await import('../../scripts/indexer.js');
    const emitter = new EventEmitter();
    const { waitUntilExit, unmount } = render(<IndexerProgress emitter={emitter} />);
    runIndexAll({ all: !!flags.all, onProgress: (event) => emitter.emit('progress', event) })
      .then(() => {
        setTimeout(() => unmount(), 200);
      });
    await waitUntilExit();
    break;
  }

  case 'stats': {
    const { getStats } = await import('../../scripts/db.js');
    const { count, lastIndexed, dbPath } = getStats();
    const { waitUntilExit } = render(<Stats count={count} lastIndexed={lastIndexed} dbPath={dbPath} />);
    await waitUntilExit();
    break;
  }

  default: {
    const { waitUntilExit } = render(<Help />);
    await waitUntilExit();
    break;
  }
}
