/**
 * Creates the PDF worker. Kept in its own module so the single-file build can swap it for a stub
 * (that build has no separate files, so it reads PDFs on the main thread).
 * The worker is a same-origin module worker: the page's `worker-src 'self'` allows it.
 */
export function createPdfWorker() {
  return new Worker(new URL('./pdfWorker.js', import.meta.url), { type: 'module' });
}
