import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';

export function ipMatches(ip: string, rule: string): boolean {
  try {
    const list = new BlockList();
    const [network, prefix] = rule.split('/');
    const family = isIP(network);
    if (!family) return false;
    const type = family === 6 ? 'ipv6' : 'ipv4';
    if (prefix === undefined) list.addAddress(network, type);
    else list.addSubnet(network, Number(prefix), type);
    return list.check(ip, isIP(ip) === 6 ? 'ipv6' : 'ipv4');
  } catch {
    return false;
  }
}
function sensitive(ip: string) {
  return [
    '127.0.0.0/8',
    '169.254.0.0/16',
    '0.0.0.0/8',
    '100.100.100.200',
    'fd00:ec2::254',
    '::1',
    '::',
    'fe80::/10',
    '::ffff:127.0.0.0/104',
    '::ffff:169.254.0.0/112',
  ].some((r) => ipMatches(ip, r));
}
export async function authorizeUrl(
  raw: string,
  allowlist: string,
  resolve = async (host: string) => lookup(host, { all: true }),
) {
  const url = new URL(raw);
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password
  )
    throw new Error('Only credential-free HTTP/HTTPS URLs are supported');
  const rules = allowlist
    .split(',')
    .map((r) => r.trim().toLowerCase())
    .filter(Boolean);
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  const hostAllowed =
    rules.includes(host) || rules.includes(url.host.toLowerCase());
  if (!rules.length) throw new Error('Web URL import is disabled');
  const addresses = isIP(host)
    ? [{ address: host, family: isIP(host) }]
    : await resolve(host);
  if (
    !addresses.length ||
    addresses.some(({ address }) => {
      const explicit =
        rules.some((r) => ipMatches(address, r)) ||
        (isIP(host) !== 0 && rules.includes(url.host.toLowerCase()));
      // Hostname grants never implicitly authorize loopback or metadata networks.
      return !explicit && (!hostAllowed || sensitive(address));
    })
  )
    throw new Error('Web import destination is not allowlisted');
  return { url, address: addresses[0].address, family: addresses[0].family };
}
/** Fetch through the validated IP, preserving Host/TLS SNI. Never forward browser credentials. */
export async function fetchPinned(
  raw: string,
  allowlist: string,
  timeout: number,
) {
  const target = await authorizeUrl(raw, allowlist);
  return new Promise<{
    status: number;
    headers: Record<string, string>;
    body: Buffer;
  }>((resolve, reject) => {
    const request = (
      target.url.protocol === 'https:' ? httpsRequest : httpRequest
    )(
      target.url,
      {
        method: 'GET',
        family: target.family,
        headers: { 'User-Agent': 'FINE-Web-Import', Accept: '*/*' },
        lookup: (_host, _options, callback) =>
          callback(null, target.address, target.family),
      },
      (response) => {
        const chunks: Buffer[] = [];
        let size = 0;
        response.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > 8 * 1024 * 1024)
            request.destroy(new Error('Web import response exceeds 8 MB'));
          else chunks.push(chunk);
        });
        response.on('error', reject);
        response.on('end', () => {
          const headers: Record<string, string> = {};
          for (const key of ['content-type', 'location']) {
            const value = response.headers[key];
            if (typeof value === 'string') headers[key] = value;
          }
          resolve({
            status: response.statusCode ?? 502,
            headers,
            body: Buffer.concat(chunks),
          });
        });
      },
    );
    request.setTimeout(timeout, () =>
      request.destroy(new Error('Web import request timed out')),
    );
    request.on('error', reject);
    request.end();
  });
}
