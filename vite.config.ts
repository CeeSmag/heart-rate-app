/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { devRecorder } from './tools/devRecorder.ts';

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig(({ mode }) => ({
  // self-signed https only for the dev server, so the phone allows getUserMedia over LAN
  plugins: [
    preact(),
    ...(mode === 'development' ? [basicSsl(), devRecorder(r('./datasets/raw'))] : []),
  ],
  resolve: {
    alias: {
      '@core': r('./src/core'),
      '@services': r('./src/services'),
      '@workers': r('./src/workers'),
      '@state': r('./src/state'),
      '@ui': r('./src/ui'),
      '@tests': r('./tests'),
    },
  },
  server: {
    host: true,
    port: 5173,
  },
  build: {
    rollupOptions: {
      input: {
        main: r('./index.html'),
        spike: r('./spike/index.html'),
      },
    },
  },
  test: {
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
    exclude: ['tests/e2e/**', 'node_modules/**'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/main.tsx', 'src/**/*.d.ts'],
      reporter: ['text', 'html', 'lcov'],
    },
  },
}));
