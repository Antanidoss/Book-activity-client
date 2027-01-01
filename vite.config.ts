/// <reference types="vitest/config" />
import { availableParallelism } from 'node:os';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tsconfigPaths from 'vite-tsconfig-paths';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  plugins: [react(), tsconfigPaths()],
  resolve: {
    // Use one JSZip scheduler for both archive validation and EPUB.js.
    alias: [
      {
        find: /^jszip(?:\/dist\/jszip)?$/,
        replacement: fileURLToPath(import.meta.resolve('jszip')),
      },
    ],
  },
  test: { maxWorkers: Math.min(20, availableParallelism()) },
  server: {
    host: '0.0.0.0',
    port: 3000,
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
  },
});
