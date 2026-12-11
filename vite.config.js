import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    vue(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Ultimate Speed Reading',
        short_name: 'Speed Reading',
        description: 'Lesegeschwindigkeit, Blicksteuerung und Gedächtnis trainieren.',
        lang: 'de',
        theme_color: '#1D2433',
        background_color: '#F5F7FA',
        display: 'standalone',
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,woff2,json}'],
      },
    }),
  ],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'happy-dom',
    include: ['tests/unit/**/*.test.js', 'tests/component/**/*.test.js'],
    setupFiles: ['tests/setup.js'],
    coverage: {
      provider: 'v8',
      include: ['src/core/**', 'src/engines/**/*.js'],
      exclude: ['src/core/useWakeLock.js', 'src/core/useReducedMotion.js', 'src/core/useKeyboard.js'],
      thresholds: { lines: 90, functions: 90, statements: 90, branches: 80 },
    },
  },
});
