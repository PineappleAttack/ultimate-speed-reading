/**
 * Background worker for PDF text extraction (a same-origin module worker, see `pdfClient.js`).
 * It runs `parsePdf` off the main thread, so the page stays responsive on large PDFs.
 * pdf.js itself still runs without a second, nested worker (see `pdf.js`).
 *
 * Messages in:  { type:'parse', buffer:ArrayBuffer, maxPages?:number, maxChars?:number }
 * Messages out: { type:'ready' } | { type:'progress', value:number } | { type:'done', result } |
 *               { type:'error', code:string, detail:object }
 */
import { parsePdf } from '@/core/helper/pdf.js';
import { ImportError } from '@/core/helper/importText.js';

/**
 * @param {{ postMessage:(m:any)=>void }} scope  the worker scope (injected for tests)
 * @param {{ data:any }} event
 */
export async function handleMessage(scope, event) {
  const msg = event.data;
  if (msg?.type !== 'parse') return;
  try {
    const result = await parsePdf(msg.buffer, {
      maxPages: msg.maxPages,
      maxChars: msg.maxChars,
      onProgress: (value) => scope.postMessage({ type: 'progress', value }),
    });
    scope.postMessage({ type: 'done', result });
  } catch (e) {
    const known = e instanceof ImportError;
    scope.postMessage({ type: 'error', code: known ? e.code : 'pdfWorker', detail: known ? e.detail : {} });
  }
}

/* c8 ignore next 4 -- only runs inside a real worker */
if (typeof globalThis.WorkerGlobalScope === 'function' && globalThis instanceof globalThis.WorkerGlobalScope) {
  globalThis.onmessage = (event) => { handleMessage(globalThis, event); };
  globalThis.postMessage({ type: 'ready' });
}
