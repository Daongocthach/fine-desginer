import { BadRequestException } from '@nestjs/common';
import {
  assertDatabaseHostAllowed,
  DatabaseHostNotAllowedError,
} from './adapters/database-host-policy';
import { assertSavedPasswordReusable } from './database-connection-config.utils';

const saved = {
  type: 'POSTGRESQL',
  host: 'db.plant.local',
  port: 5432,
  username: 'reader',
  tlsEnabled: true,
  tlsVerifyCertificate: true,
};

describe('assertSavedPasswordReusable', () => {
  it('reuses the saved password for the same server', () => {
    expect(() =>
      assertSavedPasswordReusable(saved, { ...saved, host: 'DB.plant.local ' }),
    ).not.toThrow();
  });

  it.each([
    ['host', { host: 'attacker.example' }],
    ['port', { port: 5433 }],
    ['type', { type: 'MYSQL' }],
    ['user', { username: 'admin' }],
    ['TLS off', { tlsEnabled: false }],
    ['no certificate check', { tlsVerifyCertificate: false }],
  ])('asks for the password again when the %s changes', (_, change) => {
    expect(() =>
      assertSavedPasswordReusable(saved, { ...saved, ...change }),
    ).toThrow(BadRequestException);
  });
});

describe('assertDatabaseHostAllowed', () => {
  const env = { ...process.env };
  afterEach(() => {
    process.env = { ...env };
  });

  it.each([
    '169.254.169.254',
    '0.0.0.0',
    '::',
    'fe80::1',
    '::ffff:169.254.1.1',
  ])('refuses %s', async (host) => {
    await expect(assertDatabaseHostAllowed(host, 5432)).rejects.toBeInstanceOf(
      DatabaseHostNotAllowedError,
    );
  });

  it('refuses loopback in production only', async () => {
    process.env.NODE_ENV = 'development';
    await expect(
      assertDatabaseHostAllowed('127.0.0.1', 3306),
    ).resolves.toBeUndefined();
    process.env.NODE_ENV = 'production';
    await expect(
      assertDatabaseHostAllowed('127.0.0.1', 3306),
    ).rejects.toBeInstanceOf(DatabaseHostNotAllowedError);
  });

  it('allows plant network addresses', async () => {
    process.env.NODE_ENV = 'production';
    await expect(
      assertDatabaseHostAllowed('192.168.1.20', 1433),
    ).resolves.toBeUndefined();
  });

  it('lets DATABASE_CONNECTIONS_ALLOW_INTERNAL lift the rule', async () => {
    process.env.DATABASE_CONNECTIONS_ALLOW_INTERNAL = 'true';
    await expect(
      assertDatabaseHostAllowed('169.254.169.254', 80),
    ).resolves.toBeUndefined();
  });
});
