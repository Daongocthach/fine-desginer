import { validateEnvironment } from './env.validation';

describe('validateEnvironment - Runtime ports', () => {
  const baseConfig: Record<string, unknown> = {
    DATABASE_URL: 'postgresql://postgres:password@localhost:5432/test',
    JWT_SECRET: 'a-very-long-secret-key-that-is-at-least-32-chars-long',
    NODE_ENV: 'test',
  };

  it('leaves runtime ports undefined when both are empty or omitted', () => {
    const config = validateEnvironment({ ...baseConfig });
    expect(config.RUNTIME_PORT_FIRST).toBeUndefined();
    expect(config.RUNTIME_PORT_LAST).toBeUndefined();
    expect(config.RUNTIME_PORT_LISTEN).toBe(false);

    const configWithBlanks = validateEnvironment({
      ...baseConfig,
      RUNTIME_PORT_FIRST: '',
      RUNTIME_PORT_LAST: '   ',
    });
    expect(configWithBlanks.RUNTIME_PORT_FIRST).toBeUndefined();
    expect(configWithBlanks.RUNTIME_PORT_LAST).toBeUndefined();
  });

  it('throws when only RUNTIME_PORT_FIRST is set', () => {
    expect(() =>
      validateEnvironment({
        ...baseConfig,
        RUNTIME_PORT_FIRST: '9001',
      }),
    ).toThrow('Both RUNTIME_PORT_FIRST and RUNTIME_PORT_LAST must be configured together');
  });

  it('throws when only RUNTIME_PORT_LAST is set', () => {
    expect(() =>
      validateEnvironment({
        ...baseConfig,
        RUNTIME_PORT_LAST: '9050',
      }),
    ).toThrow('Both RUNTIME_PORT_FIRST and RUNTIME_PORT_LAST must be configured together');
  });

  it('throws when port is out of valid range (1024-65535)', () => {
    expect(() =>
      validateEnvironment({
        ...baseConfig,
        RUNTIME_PORT_FIRST: '80',
        RUNTIME_PORT_LAST: '9050',
      }),
    ).toThrow('RUNTIME_PORT_FIRST and RUNTIME_PORT_LAST must be integers between 1024 and 65535');

    expect(() =>
      validateEnvironment({
        ...baseConfig,
        RUNTIME_PORT_FIRST: '9001',
        RUNTIME_PORT_LAST: '70000',
      }),
    ).toThrow('RUNTIME_PORT_FIRST and RUNTIME_PORT_LAST must be integers between 1024 and 65535');
  });

  it('throws when FIRST is greater than LAST', () => {
    expect(() =>
      validateEnvironment({
        ...baseConfig,
        RUNTIME_PORT_FIRST: '9050',
        RUNTIME_PORT_LAST: '9001',
      }),
    ).toThrow('RUNTIME_PORT_FIRST must be less than or equal to RUNTIME_PORT_LAST');
  });

  it('throws when port range exceeds 999 ports', () => {
    expect(() =>
      validateEnvironment({
        ...baseConfig,
        RUNTIME_PORT_FIRST: '9001',
        RUNTIME_PORT_LAST: '10000', // 1000 ports
      }),
    ).toThrow('The runtime port range cannot exceed 999 ports');
  });

  it('validates and converts valid port range and handles RUNTIME_PORT_LISTEN', () => {
    const config = validateEnvironment({
      ...baseConfig,
      RUNTIME_PORT_FIRST: '9001',
      RUNTIME_PORT_LAST: '9050',
      RUNTIME_PORT_LISTEN: 'true',
    });
    expect(config.RUNTIME_PORT_FIRST).toBe(9001);
    expect(config.RUNTIME_PORT_LAST).toBe(9050);
    expect(config.RUNTIME_PORT_LISTEN).toBe(true);

    const configListenFalse = validateEnvironment({
      ...baseConfig,
      RUNTIME_PORT_FIRST: 9001,
      RUNTIME_PORT_LAST: 9001, // exactly 1 port
      RUNTIME_PORT_LISTEN: 'false',
    });
    expect(configListenFalse.RUNTIME_PORT_FIRST).toBe(9001);
    expect(configListenFalse.RUNTIME_PORT_LAST).toBe(9001);
    expect(configListenFalse.RUNTIME_PORT_LISTEN).toBe(false);
  });

  it('throws on invalid RUNTIME_PORT_LISTEN', () => {
    expect(() =>
      validateEnvironment({
        ...baseConfig,
        RUNTIME_PORT_LISTEN: 'yes',
      }),
    ).toThrow('RUNTIME_PORT_LISTEN must be true or false');
  });
});

describe('validateEnvironment - unrestricted integration hosts', () => {
  it.each(['test', 'production'])(
    'ignores legacy host/origin lists in %s',
    (environment) => {
      const config = validateEnvironment({
        DATABASE_URL: 'postgresql://postgres:password@localhost:5432/test',
        JWT_SECRET: 'a-very-long-secret-key-that-is-at-least-32-chars-long',
        NODE_ENV: environment,
        COOKIE_SECURE: 'true',
        CORS_ORIGINS: 'http://old-host',
        OPC_UA_ALLOWED_HOSTS: 'localhost',
        MODBUS_ALLOWED_HOSTS: '127.0.0.1',
        MQTT_ALLOWED_HOSTS: 'localhost',
        ENABLED_DRIVERS: 'mqtt',
      });
      expect(config.CORS_ORIGINS).toBe('*');
      expect(config.OPC_UA_ALLOWED_HOSTS).toBe('*');
      expect(config.MODBUS_ALLOWED_HOSTS).toBe('*');
      expect(config.MQTT_ALLOWED_HOSTS).toBe('*');
      expect(config.ENABLED_DRIVERS).toEqual(['mqtt']);
    },
  );
});

describe('validateEnvironment - cookie security', () => {
  const base = {
    DATABASE_URL: 'postgresql://postgres:password@localhost:5432/test',
    JWT_SECRET: 'a-very-long-secret-key-that-is-at-least-32-chars-long',
    NODE_ENV: 'production',
  };

  it('defaults to Secure cookies in production', () => {
    expect(validateEnvironment(base).COOKIE_SECURE).toBe('true');
  });

  it('allows plain-HTTP cookies in production for HTTP-only plant installs', () => {
    expect(
      validateEnvironment({ ...base, COOKIE_SECURE: 'false' }).COOKIE_SECURE,
    ).toBe('false');
  });

  it('still requires Secure with SameSite=None', () => {
    expect(() =>
      validateEnvironment({
        ...base,
        COOKIE_SECURE: 'false',
        COOKIE_SAME_SITE: 'none',
      }),
    ).toThrow('COOKIE_SECURE must be true with SameSite=None');
  });
});

describe('validateEnvironment - COOKIE_SECURE=auto', () => {
  it('accepts auto for installs that serve HTTP and HTTPS', () => {
    expect(
      validateEnvironment({
        DATABASE_URL: 'postgresql://postgres:password@localhost:5432/test',
        JWT_SECRET: 'a-very-long-secret-key-that-is-at-least-32-chars-long',
        NODE_ENV: 'production',
        COOKIE_SECURE: 'auto',
      }).COOKIE_SECURE,
    ).toBe('auto');
  });
});
