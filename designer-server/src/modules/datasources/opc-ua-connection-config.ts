/** Validated OPC UA connection settings from a datasource config (OpcUaClientService.parseConfig). */
import { BadRequestException } from '@nestjs/common';
import {
  MessageSecurityMode,
  SecurityPolicy,
  UserIdentityInfo,
  UserTokenType,
} from 'node-opcua';
import { ConfigService } from '@nestjs/config';
import type { OpcUaConnectionConfig } from './opc-ua-client.service';
import { createHash } from 'node:crypto';

export function parseOpcUaConnectionConfig(
  settings: ConfigService,
  raw: unknown,
): OpcUaConnectionConfig {
  const config = objectValue(raw);
  const endpoint = stringValue(config.endpoint ?? config.endpointUrl);
  if (!endpoint) {
    throw new BadRequestException(
      'OPC UA datasource config.endpoint must be an opc.tcp:// URL',
    );
  }
  assertEndpointAllowed(settings, endpoint);

  const securityMode = parseSecurityMode(
    stringValue(config.securityMode ?? config.security_mode) ?? 'None',
  );
  const securityPolicy = parseSecurityPolicy(
    stringValue(config.securityPolicy ?? config.security_policy) ?? 'None',
  );
  const configuredTimeout = Number(
    config.connectionTimeoutMs ?? config.connection_timeout_ms ?? 5000,
  );
  const connectionTimeoutMs = Number.isFinite(configuredTimeout)
    ? Math.min(Math.max(configuredTimeout, 1000), 60_000)
    : 5000;

  return {
    endpoint,
    securityMode,
    securityPolicy,
    connectionTimeoutMs,
    userIdentity: userIdentity(config),
  };
}

export function assertEndpointAllowed(
  settings: ConfigService,
  endpoint: string,
): void {
  let parsed: URL;
  try {
    parsed = new URL(endpoint);
  } catch {
    throw new BadRequestException(
      'OPC UA datasource config.endpoint must be a valid URL',
    );
  }
  if (parsed.protocol !== 'opc.tcp:' || !parsed.hostname) {
    throw new BadRequestException(
      'OPC UA datasource config.endpoint must be an opc.tcp:// URL',
    );
  }
  if (parsed.username || parsed.password) {
    throw new BadRequestException(
      'OPC UA credentials must not be embedded in the endpoint URL',
    );
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  const allowedHosts = allowedOpcUaHosts(settings);
  if (!allowedHosts.includes('*') && !allowedHosts.includes(hostname)) {
    throw new BadRequestException('OPC UA endpoint host is not allowed');
  }
}

function allowedOpcUaHosts(settings: ConfigService): string[] {
  return settings
    .get<string>('OPC_UA_ALLOWED_HOSTS', 'localhost,127.0.0.1,::1')
    .split(',')
    .map((host) =>
      host
        .trim()
        .replace(/^\[|\]$/g, '')
        .toLowerCase(),
    )
    .filter(Boolean);
}

function userIdentity(config: Record<string, unknown>): UserIdentityInfo {
  const authentication = objectValue(config.authentication);
  const type = (
    stringValue(authentication.type ?? config.authenticationType) ?? 'anonymous'
  ).toLowerCase();

  if (type === 'anonymous') return { type: UserTokenType.Anonymous };
  if (type !== 'username') {
    throw new BadRequestException(
      'OPC UA authentication.type must be anonymous or username',
    );
  }

  const userName = stringValue(
    authentication.username ?? authentication.userName ?? config.username,
  );
  const password = stringValue(authentication.password ?? config.password);
  if (!userName || password === undefined) {
    throw new BadRequestException(
      'OPC UA username authentication requires username and password',
    );
  }
  return { type: UserTokenType.UserName, userName, password };
}

function parseSecurityMode(value: string): MessageSecurityMode {
  const key = value.replace(/[_\s-]/g, '').toLowerCase();
  if (key === 'none') return MessageSecurityMode.None;
  if (key === 'sign') return MessageSecurityMode.Sign;
  if (key === 'signandencrypt') return MessageSecurityMode.SignAndEncrypt;
  throw new BadRequestException(`Unsupported OPC UA security mode: ${value}`);
}

function parseSecurityPolicy(value: string): SecurityPolicy {
  const policy = Object.values(SecurityPolicy).find(
    (candidate) =>
      candidate.toLowerCase() === value.toLowerCase() ||
      candidate.split('#').pop()?.toLowerCase() === value.toLowerCase(),
  );
  if (!policy) {
    throw new BadRequestException(
      `Unsupported OPC UA security policy: ${value}`,
    );
  }
  return policy;
}

export function objectValue(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function stringValue(value: unknown): string | undefined {
  return typeof value === 'string' ? value.trim() : undefined;
}

/** Hash of the connection identity; credentials are never kept as map keys. */
export function poolKey(config: OpcUaConnectionConfig): string {
  return createHash('sha256')
    .update(
      JSON.stringify([
        config.endpoint,
        config.securityMode,
        config.securityPolicy,
        config.userIdentity,
      ]),
    )
    .digest('hex');
}
