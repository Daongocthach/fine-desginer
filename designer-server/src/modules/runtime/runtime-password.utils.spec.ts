import {
  DUMMY_RUNTIME_PASSWORD_HASH,
  hashRuntimePassword,
  RUNTIME_HASH_PATTERN,
  verifyRuntimePassword,
} from './runtime-password.utils';

describe('runtime-password.utils', () => {
  it('hashes passwords into scrypt$<saltHex>$<hashHex> format and verifies successfully', async () => {
    const password = 'my-secret-password-123';
    const hash = await hashRuntimePassword(password);
    expect(RUNTIME_HASH_PATTERN.test(hash)).toBe(true);
    expect(await verifyRuntimePassword(password, hash)).toBe(true);
  });

  it('rejects wrong passwords', async () => {
    const hash = await hashRuntimePassword('correct-password');
    expect(await verifyRuntimePassword('wrong-password', hash)).toBe(false);
  });

  it('generates different salts and hashes for the same password', async () => {
    const hash1 = await hashRuntimePassword('same-password');
    const hash2 = await hashRuntimePassword('same-password');
    expect(hash1).not.toBe(hash2);
    expect(await verifyRuntimePassword('same-password', hash1)).toBe(true);
    expect(await verifyRuntimePassword('same-password', hash2)).toBe(true);
  });

  it('safely rejects malformed or invalid hash formats', async () => {
    expect(await verifyRuntimePassword('pass', null)).toBe(false);
    expect(await verifyRuntimePassword('pass', undefined)).toBe(false);
    expect(await verifyRuntimePassword('pass', '')).toBe(false);
    expect(await verifyRuntimePassword('pass', 'plain-text')).toBe(false);
    expect(await verifyRuntimePassword('pass', 'bcrypt$123$456')).toBe(false);
    expect(await verifyRuntimePassword('pass', 'scrypt$short$hash')).toBe(false);
    expect(
      await verifyRuntimePassword(
        'pass',
        `scrypt$${'g'.repeat(32)}$${'0'.repeat(128)}`,
      ),
    ).toBe(false);
  });

  it('verifies DUMMY_RUNTIME_PASSWORD_HASH as false without error', async () => {
    expect(
      await verifyRuntimePassword('any-password', DUMMY_RUNTIME_PASSWORD_HASH),
    ).toBe(false);
  });
});
