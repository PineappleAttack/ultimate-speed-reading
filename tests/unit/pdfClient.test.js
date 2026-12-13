import { describe, it, expect, vi } from 'vitest';
import { parsePdfInWorker } from '@/core/helper/pdfClient.js';
import { handleMessage } from '@/core/helper/pdfWorker.js';
import { ImportError } from '@/core/helper/importText.js';
import { makePdf } from '../helpers/pdfFixture.js';

/** A worker double: tests drive it by calling `emit`. */
function fakeWorker() {
  const w = {
    posted: [], terminated: false,
    postMessage(m) { w.posted.push(m); },
    terminate() { w.terminated = true; },
    emit(data) { w.onmessage?.({ data }); },
    fail() { w.onerror?.({ preventDefault() {} }); },
  };
  return w;
}
const buf = () => new Uint8Array([1, 2, 3]).buffer;

describe('parsePdfInWorker', () => {
  it('sends the job, reports progress and resolves with the result', async () => {
    const w = fakeWorker();
    const progress = [];
    const p = parsePdfInWorker(buf(), { createWorker: () => w, onProgress: (x) => progress.push(x), maxPages: 5, maxChars: 99 });
    await Promise.resolve();
    expect(w.posted[0]).toMatchObject({ type: 'parse', maxPages: 5, maxChars: 99 });
    w.emit({ type: 'ready' });
    w.emit({ type: 'progress', value: 0.5 });
    w.emit({ type: 'done', result: { text: 'x', pages: 1 } });
    expect(await p).toEqual({ text: 'x', pages: 1 });
    expect(progress).toEqual([0.5]);
    expect(w.terminated).toBe(true);
  });

  it('turns worker errors into ImportErrors with their code and detail', async () => {
    const w = fakeWorker();
    const p = parsePdfInWorker(buf(), { createWorker: () => w });
    await Promise.resolve();
    w.emit({ type: 'error', code: 'pdfTooManyPages', detail: { max: 2000 } });
    await expect(p).rejects.toMatchObject({ code: 'pdfTooManyPages', detail: { max: 2000 } });
    expect(w.terminated).toBe(true);
  });

  it('cancels: terminates the worker and rejects with an AbortError', async () => {
    const w = fakeWorker();
    const ctl = new AbortController();
    const p = parsePdfInWorker(buf(), { createWorker: () => w, signal: ctl.signal });
    await Promise.resolve();
    w.emit({ type: 'progress', value: 0.1 });
    ctl.abort();
    await expect(p).rejects.toMatchObject({ name: 'AbortError' });
    expect(w.terminated).toBe(true);
    w.emit({ type: 'done', result: {} }); // late messages are ignored
  });

  it('rejects at once when already cancelled', async () => {
    const ctl = new AbortController();
    ctl.abort();
    await expect(parsePdfInWorker(buf(), { createWorker: () => fakeWorker(), signal: ctl.signal })).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('reports a crash after the worker started as pdfWorker', async () => {
    const w = fakeWorker();
    const p = parsePdfInWorker(buf(), { createWorker: () => w });
    await Promise.resolve();
    w.emit({ type: 'ready' });
    w.fail();
    await expect(p).rejects.toMatchObject({ code: 'pdfWorker' });
    const w2 = fakeWorker();
    const p2 = parsePdfInWorker(buf(), { createWorker: () => w2 });
    await Promise.resolve();
    w2.onmessageerror();
    await expect(p2).rejects.toBeInstanceOf(ImportError);
  });

  it('falls back to this thread when the worker cannot start', async () => {
    const w = fakeWorker();
    const fallback = vi.fn(async () => ({ text: 'main', pages: 1 }));
    const p = parsePdfInWorker(buf(), { createWorker: () => w, fallback });
    await Promise.resolve();
    w.fail(); // before any message: script could not be loaded
    expect(await p).toEqual({ text: 'main', pages: 1 });
    expect(fallback).toHaveBeenCalledOnce();
    // no worker at all, or creating it throws
    expect(await parsePdfInWorker(buf(), { createWorker: () => null, fallback })).toEqual({ text: 'main', pages: 1 });
    expect(await parsePdfInWorker(buf(), { createWorker: () => { throw new Error('x'); }, fallback })).toEqual({ text: 'main', pages: 1 });
  });

  it('falls back when posting the job fails', async () => {
    const w = fakeWorker();
    w.postMessage = () => { throw new Error('clone'); };
    const fallback = async () => ({ text: 'main', pages: 1 });
    expect(await parsePdfInWorker(buf(), { createWorker: () => w, fallback })).toEqual({ text: 'main', pages: 1 });
  });

  it('uses the real parser on this thread by default', async () => {
    const r = await parsePdfInWorker(makePdf(['Eine Seite mit genug Text zum Lesen.']).buffer, { createWorker: () => null });
    expect(r.text).toContain('Eine Seite');
  });
});

describe('pdf worker message handler', () => {
  it('parses and posts progress then the result', async () => {
    const out = [];
    await handleMessage({ postMessage: (m) => out.push(m) }, { data: { type: 'parse', buffer: makePdf(['Hallo Welt, das ist ein Test.']).buffer } });
    expect(out.at(-1).type).toBe('done');
    expect(out.at(-1).result.text).toContain('Hallo Welt');
    expect(out.some((m) => m.type === 'progress')).toBe(true);
  });
  it('posts the error code, and pdfWorker for unexpected failures', async () => {
    const out = [];
    await handleMessage({ postMessage: (m) => out.push(m) }, { data: { type: 'parse', buffer: new TextEncoder().encode('nope').buffer } });
    expect(out[0]).toMatchObject({ type: 'error', code: 'notPdf' });
    const out2 = [];
    await handleMessage({ postMessage: (m) => out2.push(m) }, { data: { type: 'parse', buffer: Symbol('bad') } });
    expect(out2[0]).toMatchObject({ type: 'error', code: 'pdfWorker' });
    await handleMessage({ postMessage: () => { throw new Error('unused'); } }, { data: { type: 'other' } });
  });
});
