import { randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scryptCb);

export const RUNTIME_SCRYPT_KEYLEN = 64;
export const RUNTIME_SALT_BYTES = 16;
export const RUNTIME_HASH_PATTERN =
  /^scrypt\$([0-9a-f]{32})\$([0-9a-f]{128})$/i;

/** Constant dummy hash used for constant-time verification when user or database is missing. */
export const DUMMY_RUNTIME_PASSWORD_HASH = `scrypt$${'0'.repeat(32)}$${'0'.repeat(128)}`;

/**
 * Hashes a runtime password asynchronously with scrypt: salt 16 bytes, keylen 64, Node default parameters (N=16384, r=8, p=1).
 * Output format: `scrypt$<saltHex>$<hashHex>`.
 */
export async function hashRuntimePassword(password: string): Promise<string> {
  const salt = randomBytes(RUNTIME_SALT_BYTES);
  const hash = (await scryptAsync(password, salt, RUNTIME_SCRYPT_KEYLEN)) as Buffer;
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

/**
 * Verifies a password against a stored `scrypt$<saltHex>$<hashHex>` hash using `timingSafeEqual`.
 * Malformed formats return false without throwing.
 */
export async function verifyRuntimePassword(
  password: string,
  stored: string | null | undefined,
): Promise<boolean> {
  if (!stored || typeof stored !== 'string') return false;
  const match = RUNTIME_HASH_PATTERN.exec(stored);
  if (!match) return false;
  const salt = Buffer.from(match[1], 'hex');
  const expectedHash = Buffer.from(match[2], 'hex');
  const calculatedHash = (await scryptAsync(password, salt, RUNTIME_SCRYPT_KEYLEN)) as Buffer;
  return timingSafeEqual(expectedHash, calculatedHash);
}
