import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OpcUaClientService } from './opc-ua-client.service';

describe('OpcUaClientService endpoint allowlist', () => {
  it('accepts every valid OPC UA host when wildcard is configured', () => {
    const config = {
      get: jest.fn().mockReturnValue('*'),
    } as unknown as ConfigService;
    const service = new OpcUaClientService(config);

    expect(() =>
      service.parseConfig({ endpoint: 'opc.tcp://192.168.160.27:4841' }),
    ).not.toThrow();
    expect(() =>
      service.parseConfig({ endpoint: 'opc.tcp://plc.example.internal:4840' }),
    ).not.toThrow();
  });

  it('still rejects non-OPC protocols with wildcard enabled', () => {
    const config = {
      get: jest.fn().mockReturnValue('*'),
    } as unknown as ConfigService;
    const service = new OpcUaClientService(config);

    expect(() =>
      service.parseConfig({ endpoint: 'http://192.168.1.10' }),
    ).toThrow(BadRequestException);
  });
});

describe('OpcUaClientService permissive connections', () => {
  const service = new OpcUaClientService({
    get: jest.fn().mockReturnValue('*'),
  } as unknown as ConfigService);

  it('accepts link-local and unspecified addresses with wildcard', () => {
    for (const endpoint of [
      'opc.tcp://169.254.10.10:4840',
      'opc.tcp://0.0.0.0:4840',
      'opc.tcp://[fe80::1]:4840',
    ]) {
      expect(() => service.parseConfig({ endpoint })).not.toThrow();
    }
  });

  it('accepts username authentication over SecurityMode None', () => {
    expect(() =>
      service.parseConfig({
        endpoint: 'opc.tcp://localhost:4840',
        authentication: { type: 'username', username: 'u', password: 'p' },
      }),
    ).not.toThrow();
  });
});
