import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const SERVIDOR = 'http://localhost:8000';

export default defineConfig({
  plugins: [react()],
  build: { outDir: 'dist/client', emptyOutDir: true },
  server: {
    port: 5173,
    host: true,
    proxy: {
      '/games': SERVIDOR,
      '/api': SERVIDOR,
      '/socket.io': { target: SERVIDOR, ws: true },
    },
  },
  test: { include: ['games/**/*.test.{ts,tsx}', 'src/**/*.test.{ts,tsx}'], testTimeout: 60000 },
} as any);
