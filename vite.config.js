import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { VitePWA } from 'vite-plugin-pwa';

/** Preload the fonts used on every page, so text does not jump when they arrive (layout shift). */
const preloadFonts = {
  name: 'preload-fonts',
  transformIndexHtml(_html, ctx) {
    if (!ctx.bundle) return [];
    return Object.keys(ctx.bundle)
      .filter((f) => /(atkinson-hyperlegible-latin-(400|700)-normal|literata-latin-(400|600)-normal)-.*\.woff2$/.test(f))
      .map((f) => ({ tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: '', href: `./${f}` }, injectTo: 'head' }));
  },
};

export default defineConfig({
  base: './',
  define: { __SINGLE_FILE__: false },
  plugins: [
    vue(),
    preloadFonts,
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icon.svg', 'favicon-16.png', 'favicon-32.png', 'apple-touch-icon.png'],
      manifest: {
        name: 'Ultimate Speed Reading',
        short_name: 'Speed Reading',
        description: 'Lesegeschwindigkeit, Blicksteuerung und Gedächtnis trainieren.',
        lang: 'de',
        theme_color: '#1D2433',
        background_color: '#F5F7FA',
        display: 'standalone',
        icons: [
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,woff2,json,png}'],
        // pdf.js (about 1.7 MB) is only needed for PDF import: cache it on first use instead of at install.
        // OpenDyslexic (about 115 kB) is optional: cache it the first time someone picks it.
        globIgnores: ['**/assets/pdf-*.js', '**/assets/pdf.worker-*.js', '**/assets/opendyslexic-*'],
        runtimeCaching: [{
          urlPattern: ({ url }) => url.origin === self.location.origin && /\/assets\/opendyslexic-[^/]+\.woff2?$/.test(url.pathname),
          handler: 'CacheFirst',
          options: { cacheName: 'optional-fonts', expiration: { maxEntries: 4 } },
        }, {
          urlPattern: ({ url }) => url.origin === self.location.origin && /\/assets\/pdf(\.worker)?-[^/]+\.js$/.test(url.pathname),
          handler: 'CacheFirst',
          options: { cacheName: 'pdfjs', expiration: { maxEntries: 4 } },
        }],
      },
    }),
  ],
  // The PDF worker (pdf.js inside) keeps the pdf-*.js name, so it is cached on first use like the other pdf.js files.
  worker: { format: 'es', rollupOptions: { output: { entryFileNames: 'assets/pdf-job-[hash].js', chunkFileNames: 'assets/pdf-[name]-[hash].js' } } },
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
      exclude: ['src/core/useWakeLock.js', 'src/core/useReducedMotion.js', 'src/core/useKeyboard.js', 'src/core/helper/pdfWorkerFactory.js'],
      thresholds: { lines: 90, functions: 90, statements: 90, branches: 80 },
    },
  },
});
