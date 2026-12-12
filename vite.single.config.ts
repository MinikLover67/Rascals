import { defineConfig, mergeConfig } from 'vite'
import baseConfig from './vite.config.ts'

// Config for the phone web app build (npm run build:single): one JS chunk
// + one CSS file, so scripts/make-singlefile.mjs can inline everything into
// a single self-contained HTML file the desktop app can embed and serve.
export default mergeConfig(
  baseConfig,
  defineConfig({
    build: {
      rollupOptions: {
        output: {
          // No code splitting: every dynamic import stays in the single chunk.
          // Vite 8 deprecates this in favour of codeSplitting: false, but that
          // changes the emitted HTML and breaks make-singlefile.mjs for now.
          inlineDynamicImports: true,
        },
      },
    },
  }),
)
