import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tsconfigPaths from 'vite-tsconfig-paths';
import { resolve } from 'node:path';

export default defineConfig({
  plugins: [react(), tsconfigPaths()],
  build: {
    outDir: 'dist-admin',
    emptyOutDir: true,
    rollupOptions: { input: resolve(__dirname, 'admin/index.html') },
  },
  server: { host: '0.0.0.0', port: 3001 },
});
