import { authorizeUrl, ipMatches } from './security';

describe('web import network policy', () => {
  const dns = (address: string) =>
    jest.fn().mockResolvedValue([{ address, family: 4 }]);
  it('disables fetching by default and rejects non-HTTP protocols/credentials', async () => {
    await expect(
      authorizeUrl('https://example.com', '', dns('93.184.216.34')),
    ).rejects.toThrow('disabled');
    for (const url of [
      'file:///etc/passwd',
      'ftp://example.com',
      'https://user:pass@example.com',
    ])
      await expect(
        authorizeUrl(url, 'example.com', dns('93.184.216.34')),
      ).rejects.toThrow('credential-free');
  });
  it('matches exact hosts and host ports, never suffixes', async () => {
    await expect(
      authorizeUrl('https://example.com', 'example.com', dns('93.184.216.34')),
    ).resolves.toMatchObject({ address: '93.184.216.34' });
    await expect(
      authorizeUrl(
        'http://example.com:8080',
        'example.com:8080',
        dns('93.184.216.34'),
      ),
    ).resolves.toBeDefined();
    await expect(
      authorizeUrl(
        'http://example.com:8081',
        'example.com:8080',
        dns('93.184.216.34'),
      ),
    ).rejects.toThrow('not allowlisted');
    await expect(
      authorizeUrl(
        'https://evil.example.com',
        'example.com',
        dns('93.184.216.34'),
      ),
    ).rejects.toThrow();
  });
  it('rejects metadata/loopback DNS rebinding unless explicitly allowed by IP', async () => {
    for (const ip of [
      '127.0.0.1',
      '169.254.169.254',
      '::1',
      '::ffff:127.0.0.1',
    ])
      await expect(
        authorizeUrl('http://allowed.test', 'allowed.test', dns(ip)),
      ).rejects.toThrow('not allowlisted');
    await expect(
      authorizeUrl(
        'http://allowed.test',
        'allowed.test,127.0.0.1/32',
        dns('127.0.0.1'),
      ),
    ).resolves.toBeDefined();
  });
  it('requires all DNS answers to pass and rechecks each call', async () => {
    const resolve = jest
      .fn()
      .mockResolvedValueOnce([{ address: '192.168.1.5', family: 4 }])
      .mockResolvedValueOnce([
        { address: '192.168.1.5', family: 4 },
        { address: '127.0.0.1', family: 4 },
      ]);
    await expect(
      authorizeUrl('http://design.test', '192.168.0.0/16', resolve),
    ).resolves.toBeDefined();
    await expect(
      authorizeUrl('http://design.test', '192.168.0.0/16', resolve),
    ).rejects.toThrow();
  });
  it('supports IPv4/IPv6 CIDRs and rejects malformed rules', () => {
    expect(ipMatches('192.168.5.4', '192.168.0.0/16')).toBe(true);
    expect(ipMatches('192.169.5.4', '192.168.0.0/16')).toBe(false);
    expect(ipMatches('2001:db8::5', '2001:db8::/32')).toBe(true);
    expect(ipMatches('127.0.0.1', 'invalid/0')).toBe(false);
  });
});
