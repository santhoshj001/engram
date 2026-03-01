import esbuild from 'esbuild';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

// Plugin: replace react-devtools-core with a no-op stub so it bundles cleanly
// (Ink imports it conditionally behind process.env.DEV, but ESM hoisting means
//  we must provide a real module rather than marking it external.)
const devtoolsStubPlugin = {
  name: 'devtools-stub',
  setup(build) {
    build.onResolve({ filter: /^react-devtools-core$/ }, () => ({
      path: resolve(__dirname, 'src/stubs/react-devtools-core.js'),
    }));
  },
};

await esbuild.build({
  entryPoints: ['src/bin/engram.jsx'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile: 'dist/engram.js',
  // Keep native bindings external — esbuild cannot bundle them
  external: ['better-sqlite3', 'sqlite-vec', '@huggingface/transformers'],
  jsx: 'automatic',
  // Ensure Ink's DEV branch is never triggered in production build
  define: {
    'process.env.DEV': '"false"',
    'process.env.NODE_ENV': '"production"',
  },
  plugins: [devtoolsStubPlugin],
  // Polyfill CommonJS require() for ink's signal-exit and other CJS deps
  // that use require() internally in an ESM output bundle
  banner: {
    js: "import { createRequire } from 'module'; const require = createRequire(import.meta.url);",
  },
});
