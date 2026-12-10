import { HTTP_CODE_METADATA } from '@nestjs/common/constants';
import { NotFoundException } from '@nestjs/common';
import { RuntimePublicationService } from './runtime-publication.service';
import { RuntimeHttpApiController } from '../datasources/runtime-http-api.controller';
import type { HttpApiAuthService } from '../datasources/http-api/http-api-auth.service';
import type { HttpApiClient } from '../datasources/http-api/http-api.client';

jest.mock('../datasources/opc-ua-client.service', () => ({
  OpcUaClientService: class {},
}));

describe('POST HTTP API call (runtime)', () => {
  const projectId = '10000000-0000-4000-8000-000000000001';
  let access: { assertPublished: jest.Mock };
  let auth: { callFunction: jest.Mock };
  let http: { sendDirect: jest.Mock };
  let controller: RuntimeHttpApiController;

  const answer = (status: number, body: string, extra = {}) => ({
    success: true,
    status,
    statusText: '',
    durationMs: 1,
    headers: {},
    body,
    truncated: false,
    ...(body !== '' ? { json: safeParse(body) } : {}),
    ...extra,
  });
  const safeParse = (text: string) => {
    try {
      return JSON.parse(text) as unknown;
    } catch {
      return undefined;
    }
  };

  beforeEach(() => {
    access = { assertPublished: jest.fn().mockResolvedValue(undefined) };
    auth = { callFunction: jest.fn() };
    http = { sendDirect: jest.fn() };
    controller = new RuntimeHttpApiController(
      access as unknown as RuntimePublicationService,
      auth as unknown as HttpApiAuthService,
      http as unknown as HttpApiClient,
    );
  });

  it('returns HTTP 200 for the call', () => {
    expect(
      Reflect.getMetadata(HTTP_CODE_METADATA, controller.callHttpApi),
    ).toBe(200);
  });

  it('blocks the call when the project is not published', async () => {
    access.assertPublished.mockRejectedValue(
      new NotFoundException('No active release for project'),
    );

    await expect(
      controller.callHttpApi(projectId, { name: 'running_products' }),
    ).rejects.toThrow('No active release for project');
    expect(auth.callFunction).not.toHaveBeenCalled();
  });

  it('propagates 404 for an unknown name', async () => {
    auth.callFunction.mockRejectedValue(
      new NotFoundException('HTTP API "nonexistent" not found'),
    );

    await expect(
      controller.callHttpApi(projectId, { name: 'nonexistent' }),
    ).rejects.toThrow('HTTP API "nonexistent" not found');
  });

  it('calls as runtime with vars and returns { success: true, data, status }', async () => {
    const rawData = { products: ['A', 'B'] };
    auth.callFunction.mockResolvedValue(answer(200, JSON.stringify(rawData)));

    const result = await controller.callHttpApi(projectId, {
      name: 'running_products',
      vars: { id: 'a b' },
    });

    expect(access.assertPublished).toHaveBeenCalledWith(projectId);
    expect(auth.callFunction).toHaveBeenCalledWith(
      projectId,
      'running_products',
      { id: 'a b' },
      'runtime',
    );
    expect(result).toEqual({ success: true, data: rawData, status: 200 });
  });

  it('returns { success: false, status, message } for a non-2xx answer without its body', async () => {
    auth.callFunction.mockResolvedValue(answer(404, '{"error":"private"}'));

    const result = await controller.callHttpApi(projectId, {
      name: 'running_products',
    });

    expect(result).toEqual({
      success: false,
      message: 'HTTP 404',
      status: 404,
    });
    expect(JSON.stringify(result)).not.toContain('private');
  });

  it('returns { success: false, message } for transport failures', async () => {
    auth.callFunction.mockResolvedValue({
      success: false,
      message: 'request timeout',
      durationMs: 10000,
    });

    const result = await controller.callHttpApi(projectId, {
      name: 'running_products',
    });

    expect(result).toEqual({ success: false, message: 'request timeout' });
  });

  it('returns a failed call for a missing variable', async () => {
    const { BadRequestException } = await import('@nestjs/common');
    auth.callFunction.mockRejectedValue(
      new BadRequestException('missing variable "id"'),
    );

    const result = await controller.callHttpApi(projectId, {
      name: 'running_products',
    });

    expect(result).toEqual({
      success: false,
      message: 'missing variable "id"',
    });
  });

  it('includes savedVariables when the call stored values', async () => {
    auth.callFunction.mockResolvedValue(
      answer(200, '{"access_token":"t"}', {
        savedVariables: [{ variable: 'api_token', ok: true }],
      }),
    );

    const result = await controller.callHttpApi(projectId, {
      name: 'login',
    });

    expect(result).toEqual({
      success: true,
      data: { access_token: 't' },
      status: 200,
      savedVariables: [{ variable: 'api_token', ok: true }],
    });
  });

  it('proxies ad-hoc fetchHttpApi for a published project', async () => {
    const res = answer(200, '{"hello":"world"}');
    http.sendDirect.mockResolvedValue(res);
    const result = await controller.fetchHttpApi(projectId, {
      url: 'https://example.com/api',
      method: 'GET',
    });
    expect(access.assertPublished).toHaveBeenCalledWith(projectId);
    expect(http.sendDirect).toHaveBeenCalledWith({
      url: 'https://example.com/api',
      method: 'GET',
    });
    expect(result).toEqual(res);
  });
});
