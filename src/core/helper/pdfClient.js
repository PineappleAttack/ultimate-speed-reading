/**
 * Read a PDF in a background Web Worker, with progress and cancel. Falls back to reading on the
 * main thread when no worker can be started (single-file build, very old browsers, worker file
 * not loadable). Nothing leaves the device: the worker is a same-origin script.
 */
import { ImportError } from '@/core/helper/importText.js';

/** Thrown when the caller cancels. Not an `ImportError`: the UI should not show it as a problem. */
export function abortError() {
  const e = new Error('aborted');
  e.name = 'AbortError';
  return e;
}

/**
 * @param {ArrayBuffer} buffer  is handed over to the worker and cannot be used afterwards
 * @param {{ onProgress?:(fraction:number)=>void, signal?:AbortSignal, maxPages?:number, maxChars?:number,
 *   createWorker?:()=>Worker|null, fallback?:(buffer:ArrayBuffer, opts:object)=>Promise<any> }} [opts]
 * @returns {Promise<{ title:string, author:string, text:string, pages:number }>}
 */
export async function parsePdfInWorker(buffer, opts = {}) {
  const { onProgress = () => {}, signal, maxPages, maxChars, createWorker, fallback } = opts;
  if (signal?.aborted) throw abortError();
  const runHere = async () => {
    const parse = fallback ?? (await import('@/core/helper/pdf.js')).parsePdf;
    return parse(buffer, { maxPages, maxChars, onProgress });
  };

  let worker = null;
  try {
    worker = createWorker ? createWorker() : (await import('@/core/helper/pdfWorkerFactory.js')).createPdfWorker();
  } catch { worker = null; }
  if (!worker) return runHere();

  return new Promise((resolve, reject) => {
    let started = false;
    let settled = false;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener('abort', onAbort);
      worker.terminate();
      fn(value);
    };
    function onAbort() { finish(reject, abortError()); }
    signal?.addEventListener('abort', onAbort);

    worker.onmessage = ({ data }) => {
      if (data?.type === 'ready') started = true;
      else if (data?.type === 'progress') { started = true; onProgress(data.value); }
      else if (data?.type === 'done') finish(resolve, data.result);
      else if (data?.type === 'error') finish(reject, new ImportError(data.code, data.detail));
    };
    // The worker script could not be loaded or started: read on this thread instead.
    // A crash after it started (for example out of memory) is reported as such.
    worker.onerror = (ev) => {
      ev?.preventDefault?.();
      if (started) { finish(reject, new ImportError('pdfWorker')); return; }
      if (settled) return;
      settled = true;
      signal?.removeEventListener('abort', onAbort);
      worker.terminate();
      runHere().then(resolve, reject);
    };
    worker.onmessageerror = () => finish(reject, new ImportError('pdfWorker'));
    try {
      worker.postMessage({ type: 'parse', buffer, maxPages, maxChars }, [buffer]);
    } catch {
      worker.onerror();
    }
  });
}
