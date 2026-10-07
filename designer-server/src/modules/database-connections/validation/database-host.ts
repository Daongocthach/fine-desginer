import {
  registerDecorator,
  ValidationArguments,
  ValidationOptions,
} from 'class-validator';
import * as net from 'node:net';

export function isValidDatabaseHost(raw: string): boolean {
  if (typeof raw !== 'string') {
    return false;
  }
  const host = raw.trim();
  if (host.length < 1 || host.length > 253) {
    return false;
  }

  // Reject whitespace, protocol, path, port delimiter with colon, user/pass credentials, brackets, percent, etc.
  if (/[\s/\\?#@%[\]]/.test(host)) {
    return false;
  }

  if (host.includes(':')) {
    // IPv6 only
    if (!/^[0-9A-Fa-f:.]+$/.test(host)) {
      return false;
    }
    return net.isIPv6(host);
  }

  // Pure digits and dots -> IPv4
  if (/^[0-9.]+$/.test(host)) {
    return net.isIPv4(host);
  }

  // Hostname validation
  const labels = host.split('.');
  for (const label of labels) {
    if (label.length < 1 || label.length > 63) {
      return false;
    }
    if (!/^[A-Za-z0-9_-]+$/.test(label)) {
      return false;
    }
    if (label.startsWith('-') || label.endsWith('-')) {
      return false;
    }
  }

  return true;
}

export function IsDatabaseHost(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isDatabaseHost',
      target: object.constructor,
      propertyName,
      options: {
        message:
          'host must be a hostname or an IP address without protocol, port or path',
        ...validationOptions,
      },
      validator: {
        validate(value: unknown, _args: ValidationArguments) {
          return typeof value === 'string' && isValidDatabaseHost(value);
        },
      },
    });
  };
}
