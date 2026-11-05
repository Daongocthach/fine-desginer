import {
  DUMMY_RUNTIME_PASSWORD_HASH,
  hashRuntimePassword,
  RUNTIME_HASH_PATTERN,
  verifyRuntimePassword,
} from './runtime-password.utils';

describe('runtime-password.utils', () => {
  it('hashes passwords into scrypt$<saltHex>$<hashHex> format and verifies successfully', () => {
    const password = 'my-secret-password-123';
    const hash = hashRuntimePassword(password);
    expect(RUNTIME_HASH_PATTERN.test(hash)).toBe(true);
    expect(verifyRuntimePassword(password, hash)).toBe(true);
  });

  it('rejects wrong passwords', () => {
    const hash = hashRuntimePassword('correct-password');
    expect(verifyRuntimePassword('wrong-password', hash)).toBe(false);
  });

  it('generates different salts and hashes for the same password', () => {
    const hash1 = hashRuntimePassword('same-password');
    const hash2 = hashRuntimePassword('same-password');
    expect(hash1).not.toBe(hash2);
    expect(verifyRuntimePassword('same-password', hash1)).toBe(true);
    expect(verifyRuntimePassword('same-password', hash2)).toBe(true);
  });

  it('safely rejects malformed or invalid hash formats', () => {
    expect(verifyRuntimePassword('pass', null)).toBe(false);
    expect(verifyRuntimePassword('pass', undefined)).toBe(false);
    expect(verifyRuntimePassword('pass', '')).toBe(false);
    expect(verifyRuntimePassword('pass', 'plain-text')).toBe(false);
    expect(verifyRuntimePassword('pass', 'bcrypt$123$456')).toBe(false);
    expect(verifyRuntimePassword('pass', 'scrypt$short$hash')).toBe(false);
    expect(
      verifyRuntimePassword(
        'pass',
        `scrypt$${'g'.repeat(32)}$${'0'.repeat(128)}`,
      ),
    ).toBe(false);
  });

  it('verifies DUMMY_RUNTIME_PASSWORD_HASH as false without error', () => {
    expect(verifyRuntimePassword('any-password', DUMMY_RUNTIME_PASSWORD_HASH)).toBe(
      false,
    );
  });
});
