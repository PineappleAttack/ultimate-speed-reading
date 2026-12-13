/**
 * Passphrase-encrypted backups (Web Crypto only, no dependencies, no network).
 * Key: PBKDF2-HMAC-SHA-256 (600,000 iterations, random 16-byte salt). Cipher: AES-256-GCM with a random 12-byte IV.
 * The envelope header is bound to the ciphertext as additional authenticated data, so changing the
 * header, the salt, the IV or the ciphertext makes decryption fail. A lost passphrase cannot be recovered.
 */
export const ENCRYPTED_FORMAT = 'speedr-encrypted-backup';
export const ENCRYPTED_VERSION = 1;
export const KDF_ITERATIONS = 600_000;
export const MIN_ITERATIONS = 100_000;
export const MAX_ITERATIONS = 5_000_000;
export const MIN_PASSPHRASE_LENGTH = 10;
/** Upper bound for the base64 ciphertext of a file we are willing to decrypt (about 48 MB of plaintext). */
export const MAX_ENCRYPTED_CHARS = 64_000_000;

const SALT_BYTES = 16;
const IV_BYTES = 12;
const enc = new TextEncoder();

export class BackupCryptoError extends Error {
  /** @param {'passphrase'|'corrupt'|'unsupported'|'unavailable'} code */
  constructor(code) { super(code); this.name = 'BackupCryptoError'; this.code = code; }
}

export function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export function fromBase64(text) {
  if (typeof text !== 'string' || !/^[A-Za-z0-9+/]*={0,2}$/.test(text) || text.length % 4 !== 0) throw new BackupCryptoError('corrupt');
  const bin = atob(text);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const subtle = () => {
  const s = globalThis.crypto?.subtle;
  if (!s) throw new BackupCryptoError('unavailable');
  return s;
};

/** @returns {boolean} true when the browser can encrypt (Web Crypto needs a secure context). */
export const cryptoAvailable = () => Boolean(globalThis.crypto?.subtle);

/** @returns {boolean} whether `data` is the envelope of an encrypted backup (not yet validated in depth). */
export const isEncryptedBackup = (data) => Boolean(data) && typeof data === 'object' && data.format === ENCRYPTED_FORMAT;

/** @returns {boolean} true when the passphrase is long enough to be accepted. */
export const passphraseOk = (p) => typeof p === 'string' && [...p.normalize('NFKC')].length >= MIN_PASSPHRASE_LENGTH;

async function deriveKey(passphrase, salt, iterations) {
  const material = await subtle().importKey('raw', enc.encode(passphrase.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
  return subtle().deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

const header = (iterations) => ({ format: ENCRYPTED_FORMAT, version: ENCRYPTED_VERSION, kdf: 'PBKDF2-SHA256', iterations, cipher: 'AES-256-GCM' });
const aad = (h, salt, iv) => enc.encode(JSON.stringify([h.format, h.version, h.kdf, h.iterations, h.cipher, toBase64(salt), toBase64(iv)]));

/**
 * Encrypt a backup object.
 * @param {object} data the plain backup (see buildExport)
 * @param {string} passphrase
 * @param {{ iterations?: number }} [opts] iterations is for tests only
 */
export async function encryptBackup(data, passphrase, opts = {}) {
  if (!passphraseOk(passphrase)) throw new BackupCryptoError('passphrase');
  const iterations = opts.iterations ?? KDF_ITERATIONS;
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const key = await deriveKey(passphrase, salt, iterations);
  const h = header(iterations);
  const ct = await subtle().encrypt({ name: 'AES-GCM', iv, additionalData: aad(h, salt, iv) }, key, enc.encode(JSON.stringify(data)));
  return { ...h, salt: toBase64(salt), iv: toBase64(iv), data: toBase64(new Uint8Array(ct)) };
}

/**
 * Decrypt an envelope. A wrong passphrase and a tampered file both end in the same
 * 'passphrase' error on purpose: AES-GCM cannot tell them apart.
 * @returns {Promise<any>} the parsed backup, still to be checked with validateImport
 */
export async function decryptBackup(envelope, passphrase) {
  if (!isEncryptedBackup(envelope)) throw new BackupCryptoError('unsupported');
  const { version, kdf, cipher, iterations } = envelope;
  if (version !== ENCRYPTED_VERSION || kdf !== 'PBKDF2-SHA256' || cipher !== 'AES-256-GCM') throw new BackupCryptoError('unsupported');
  if (!Number.isInteger(iterations) || iterations < MIN_ITERATIONS || iterations > MAX_ITERATIONS) throw new BackupCryptoError('corrupt');
  if (typeof envelope.data !== 'string' || envelope.data.length > MAX_ENCRYPTED_CHARS) throw new BackupCryptoError('corrupt');
  const salt = fromBase64(envelope.salt);
  const iv = fromBase64(envelope.iv);
  const ct = fromBase64(envelope.data);
  if (salt.length !== SALT_BYTES || iv.length !== IV_BYTES || ct.length < 16) throw new BackupCryptoError('corrupt');
  if (typeof passphrase !== 'string' || !passphrase) throw new BackupCryptoError('passphrase');
  const key = await deriveKey(passphrase, salt, iterations);
  let plain;
  try {
    plain = await subtle().decrypt({ name: 'AES-GCM', iv, additionalData: aad(header(iterations), salt, iv) }, key, ct);
  } catch { throw new BackupCryptoError('passphrase'); }
  try { return JSON.parse(new TextDecoder().decode(plain)); } catch { throw new BackupCryptoError('corrupt'); }
}
