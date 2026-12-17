import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: './',
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      '@shared': path.resolve(__dirname, 'shared'),
      'node:sqlite': path.resolve(__dirname, 'src/mobile/shims/nodeSqlite.ts'),
      'node:fs': path.resolve(__dirname, 'src/mobile/shims/nodeEmpty.ts'),
      'node:path': path.resolve(__dirname, 'src/mobile/shims/nodeEmpty.ts'),
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    strictPort: true,
  },
});
