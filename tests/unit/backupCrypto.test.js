import { describe, it, expect } from 'vitest';
import {
  encryptBackup, decryptBackup, isEncryptedBackup, passphraseOk, toBase64, fromBase64,
  ENCRYPTED_FORMAT, MIN_PASSPHRASE_LENGTH, cryptoAvailable, BackupCryptoError,
} from '@/core/backupCrypto.js';
import { buildExport, validateImport, diffImport } from '@/core/storage.js';

const PASS = 'correct horse battery';
const FAST = { iterations: 100_000 };
const sample = () => buildExport({
  settings: { language: 'de' },
  results: [{ id: 'a', exerciseId: 'reading-normal', timestamp: 1, raw: {}, durationMs: 10 }, { id: 'b', exerciseId: 'reading-normal', timestamp: 2 }],
  seen: { x: 5 },
  appVersion: 't',
  texts: [{ id: 't1', title: 'Ä ö ü – 日本', chapters: [{ title: 'c', text: 'Straße' }] }],
});
const code = async (p) => { try { await p; } catch (e) { return e.code; } return null; };

describe('backupCrypto', () => {
  it('is available in the test runtime', () => { expect(cryptoAvailable()).toBe(true); });

  it('round-trips and the result still passes validateImport', async () => {
    const data = sample();
    const env = await encryptBackup(data, PASS, FAST);
    expect(isEncryptedBackup(env)).toBe(true);
    expect(env.format).toBe(ENCRYPTED_FORMAT);
    expect(JSON.stringify(env)).not.toContain('Straße');
    const back = await decryptBackup(JSON.parse(JSON.stringify(env)), PASS);
    expect(back).toEqual(data);
    expect(validateImport(back).ok).toBe(true);
  });

  it('uses a fresh salt and IV every time', async () => {
    const a = await encryptBackup({ results: [] }, PASS, FAST);
    const b = await encryptBackup({ results: [] }, PASS, FAST);
    expect(a.salt).not.toBe(b.salt);
    expect(a.iv).not.toBe(b.iv);
    expect(a.data).not.toBe(b.data);
  });

  it('rejects a wrong passphrase', async () => {
    const env = await encryptBackup(sample(), PASS, FAST);
    expect(await code(decryptBackup(env, 'wrong passphrase!'))).toBe('passphrase');
    expect(await code(decryptBackup(env, ''))).toBe('passphrase');
  });

  it('rejects tampering with ciphertext, salt, iv and header', async () => {
    const env = await encryptBackup(sample(), PASS, FAST);
    const flip = (b64, i = 0) => { const u = fromBase64(b64); u[i] ^= 1; return toBase64(u); };
    expect(await code(decryptBackup({ ...env, data: flip(env.data, 3) }, PASS))).toBe('passphrase');
    expect(await code(decryptBackup({ ...env, data: flip(env.data, fromBase64(env.data).length - 1) }, PASS))).toBe('passphrase');
    expect(await code(decryptBackup({ ...env, salt: flip(env.salt) }, PASS))).toBe('passphrase');
    expect(await code(decryptBackup({ ...env, iv: flip(env.iv) }, PASS))).toBe('passphrase');
    expect(await code(decryptBackup({ ...env, iterations: env.iterations + 1 }, PASS))).toBe('passphrase');
  });

  it('rejects malformed or unsupported envelopes without deriving a key', async () => {
    const env = await encryptBackup(sample(), PASS, FAST);
    expect(await code(decryptBackup({ ...env, version: 2 }, PASS))).toBe('unsupported');
    expect(await code(decryptBackup({ ...env, kdf: 'md5' }, PASS))).toBe('unsupported');
    expect(await code(decryptBackup({ results: [] }, PASS))).toBe('unsupported');
    expect(await code(decryptBackup({ ...env, iterations: 1 }, PASS))).toBe('corrupt');
    expect(await code(decryptBackup({ ...env, iterations: 1e12 }, PASS))).toBe('corrupt');
    expect(await code(decryptBackup({ ...env, iterations: '600000' }, PASS))).toBe('corrupt');
    expect(await code(decryptBackup({ ...env, data: 'not base64!' }, PASS))).toBe('corrupt');
    expect(await code(decryptBackup({ ...env, data: 5 }, PASS))).toBe('corrupt');
    expect(await code(decryptBackup({ ...env, salt: 'AAAA' }, PASS))).toBe('corrupt');
    expect(await code(decryptBackup({ ...env, data: 'A'.repeat(64_000_004) }, PASS))).toBe('corrupt');
  });

  it('refuses short passphrases when encrypting', async () => {
    expect(passphraseOk('x'.repeat(MIN_PASSPHRASE_LENGTH - 1))).toBe(false);
    expect(passphraseOk('x'.repeat(MIN_PASSPHRASE_LENGTH))).toBe(true);
    expect(passphraseOk(undefined)).toBe(false);
    expect(await code(encryptBackup({}, 'short', FAST))).toBe('passphrase');
  });

  it('treats equivalent Unicode forms of a passphrase as the same', async () => {
    const env = await encryptBackup({ results: [] }, 'Pässwörter-123', FAST);
    expect(await decryptBackup(env, 'Pässwörter-123')).toEqual({ results: [] });
  });

  it('raises a BackupCryptoError', async () => {
    await expect(encryptBackup({}, 'x', FAST)).rejects.toBeInstanceOf(BackupCryptoError);
  });

  it('base64 helpers round-trip large buffers', () => {
    const big = new Uint8Array(100_000).map((_, i) => i % 251);
    expect(fromBase64(toBase64(big))).toEqual(big);
  });

  it('a decrypted file with bad content is still caught by validateImport', async () => {
    const env = await encryptBackup({ schemaVersion: 1, results: [{ id: 1 }] }, PASS, FAST);
    expect(validateImport(await decryptBackup(env, PASS)).ok).toBe(false);
  });
});

describe('diffImport', () => {
  it('counts new and already present results', () => {
    const d = diffImport({ results: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] }, [{ id: 'a' }, { id: 'z' }]);
    expect(d).toEqual({ added: 2, duplicates: 1, current: 2 });
  });
});

describe('replace import', () => {
  it('clearResults keeps own texts', async () => {
    const { createResultStore } = await import('@/core/storage.js');
    const store = createResultStore({ forceMemory: true });
    await store.addResult({ id: 'a', exerciseId: 'R01', timestamp: 1 });
    await store.markSeen('c', 1);
    await store.addText({ id: 't', title: 'T', chapters: [{ title: '', text: 'x' }] });
    await store.clearResults();
    expect(await store.listResults()).toEqual([]);
    expect(await store.seenMap()).toEqual({});
    expect((await store.listTexts()).length).toBe(1);
  });
});
