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
