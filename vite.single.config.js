// One self-contained HTML file: scripts, styles, fonts and all texts inlined, no service worker.
// Build with `npm run build:single`; the result is dist-single/index.html.
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { viteSingleFile } from 'vite-plugin-singlefile';

const SEARCH = 'Ultimate Speed Reading is a training app for reading speed, eye movement and memory. You work through short timed exercises such as word-by-word reading, Schulte tables and digit spans, and see your progress as charts. It looks calm and clean, in German, with light, dark and sepia themes. Also known as a speed reading trainer.';

/** Drop the icon link (no file to point to) and add the page description artifact hosts expect. */
const singleHtml = {
  name: 'single-html',
  transformIndexHtml: (html) => html
    .replace(/\s*<link rel="icon"[^>]*>/, '')
    .replace(/\s*<script src="\/theme-init.js"><\/script>/, '')
    .replace('</title>', `</title>\n    <meta name="claude:search" content="${SEARCH}" />`),
};

export default defineConfig({
  base: './',
  publicDir: false, // content is bundled through import.meta.glob instead
  define: { __SINGLE_FILE__: true },
  plugins: [vue(), singleHtml, viteSingleFile()],
  resolve: {
    alias: [
      { find: 'virtual:pwa-register/vue', replacement: fileURLToPath(new URL('./src/single/pwa-register-stub.js', import.meta.url)) },
      { find: '@/core/helper/pdfWorkerFactory.js', replacement: fileURLToPath(new URL('./src/single/pdf-worker-stub.js', import.meta.url)) },
      { find: '@', replacement: fileURLToPath(new URL('./src', import.meta.url)) },
    ],
  },
  build: { outDir: 'dist-single', emptyOutDir: true, assetsInlineLimit: 100000000, chunkSizeWarningLimit: 4000 },
});
