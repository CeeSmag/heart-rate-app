/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };
import { devRecorder } from './tools/devRecorder.ts';

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig(({ mode }) => ({
  // self-signed https only for the dev server, so the phone allows getUserMedia over LAN
  plugins: [
    preact(),
    VitePWA({
      // A new version waits until the app says so, never during a measurement (ui/lib/appUpdate.ts).
      registerType: 'prompt',
      manifest: {
        id: '/',
        name: 'Heart Rate',
        short_name: 'Heart Rate',
        description: 'Measure your heart rate with your phone camera and flashlight.',
        display: 'standalone',
        background_color: '#2b2427',
        theme_color: '#2b2427',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: '/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg}', 'apple-touch-icon.png'],
        globIgnores: ['spike/**', 'assets/spike-*'],
        navigateFallbackDenylist: [/^\/spike/],
      },
    }),
    ...(mode === 'development' ? [basicSsl(), devRecorder(r('./datasets/raw'))] : []),
  ],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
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
