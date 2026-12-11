import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// A interface é servida pelo serviço local (porta 4785). Em desenvolvimento, o Vite
// reencaminha a API e o WebSocket para o serviço que corre com `npm run dev:server`.
export default defineConfig({
  root: 'src/ui',
  base: './',
  plugins: [react()],
  build: { outDir: '../../dist/ui', emptyOutDir: true },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://127.0.0.1:4785',
      '/ws': { target: 'ws://127.0.0.1:4785', ws: true },
    },
  },
  test: { root: '.', include: ['test/**/*.test.ts'] },
} as any);
