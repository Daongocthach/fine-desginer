import { BlockList, isIP } from 'node:net';
import { lookup } from 'node:dns/promises';

/** Thrown before connecting when the host resolves to an address the backend must not reach. */
export class DatabaseHostNotAllowedError extends Error {
  readonly code = 'HOST_NOT_ALLOWED';
  constructor() {
    super('The database host is not allowed');
  }
}

/**
 * Addresses project database connections never reach: link-local (cloud
 * metadata endpoints), unspecified addresses and, in production, loopback
 * (the server itself). The application's own database is refused too (see
 * `assertDatabaseHostAllowed`). `DATABASE_CONNECTIONS_ALLOW_INTERNAL=true`
 * lifts the rule, e.g. for a plant database on the same machine.
 */
function blockedRanges(production: boolean): BlockList {
  const list = new BlockList();
  list.addSubnet('169.254.0.0', 16, 'ipv4');
  list.addSubnet('fe80::', 10, 'ipv6');
  list.addAddress('0.0.0.0', 'ipv4');
  list.addAddress('::', 'ipv6');
  if (production) {
    list.addSubnet('127.0.0.0', 8, 'ipv4');
    list.addAddress('::1', 'ipv6');
  }
  return list;
}

async function resolveAll(host: string): Promise<string[]> {
  if (isIP(host)) return [host];
  const entries = await lookup(host, { all: true, verbatim: true });
  return entries.map((entry) => entry.address);
}

/** IPv4-mapped IPv6 (`::ffff:10.0.0.1`) is checked as the IPv4 address. */
function unmapped(address: string): string {
  const match = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  return match ? match[1] : address;
}

let appDatabaseAddresses: Promise<Set<string>> | undefined;

/** `address:port` of the application's own database (from DATABASE_URL), resolved once. */
function ownDatabaseAddresses(): Promise<Set<string>> {
  appDatabaseAddresses ??= (async () => {
    try {
      const url = new URL(process.env.DATABASE_URL ?? '');
      const host = url.hostname.replace(/^\[|\]$/g, '');
      if (!host) return new Set<string>();
      const port = url.port || '5432';
      return new Set(
        (await resolveAll(host)).map(
          (address) => `${unmapped(address)}:${port}`,
        ),
      );
    } catch {
      return new Set<string>();
    }
  })();
  return appDatabaseAddresses;
}

/**
 * Throws DatabaseHostNotAllowedError when `host` resolves to a blocked
 * address or `host:port` is the application's own database. Hosts that do
 * not resolve are left to the driver, which reports HOST_NOT_FOUND.
 */
export async function assertDatabaseHostAllowed(
  host: string,
  port: number,
): Promise<void> {
  if (process.env.DATABASE_CONNECTIONS_ALLOW_INTERNAL === 'true') return;
  const name = host.trim().replace(/^\[|\]$/g, '');
  let addresses: string[];
  try {
    addresses = (await resolveAll(name)).map(unmapped);
  } catch {
    return;
  }
  const blocked = blockedRanges(process.env.NODE_ENV === 'production');
  const own = await ownDatabaseAddresses();
  for (const address of addresses) {
    const family = isIP(address) === 6 ? 'ipv6' : 'ipv4';
    if (blocked.check(address, family) || own.has(`${address}:${port}`))
      throw new DatabaseHostNotAllowedError();
  }
}
