import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import * as request from 'supertest';
import { AccessTokensService } from './access-tokens.service';
import { McpAuthGuard } from './mcp-auth.guard';
import { McpController } from './mcp.controller';
import { McpToolsService } from './mcp-tools.service';

const TOKEN = 'fdp_valid';

describe('McpController (HTTP)', () => {
  let app: INestApplication;
  const server = jest.fn();
  let enabled = true;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 1000 }])],
      controllers: [McpController],
      providers: [
        McpAuthGuard,
        {
          provide: AccessTokensService,
          useValue: {
            authenticate: (token: string) =>
              Promise.resolve(
                token === TOKEN
                  ? {
                      user: {
                        id: 'u',
                        username: 'eng',
                        role: 'ENGINEER',
                        sessionId: 'pat:t',
                      },
                      scope: 'READ',
                      tokenId: 't',
                    }
                  : null,
              ),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: (key: string, fallback?: unknown) =>
              key === 'MCP_ENABLED'
                ? enabled
                : key === 'CORS_ORIGINS'
                  ? 'http://localhost:5173'
                  : fallback,
          },
        },
        { provide: McpToolsService, useValue: { server } },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterAll(() => app.close());

  beforeEach(() => {
    enabled = true;
    server.mockReturnValue({
      info: { name: 'fine-designer', version: '0.1.0' },
      listTools: () => [],
      callTool: jest.fn(),
    });
  });

  it('requires a personal access token', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/mcp')
      .send({ jsonrpc: '2.0', id: 1, method: 'ping' });
    expect(response.status).toBe(401);
    expect(response.headers['www-authenticate']).toContain('Bearer');
    await request(app.getHttpServer())
      .post('/api/mcp')
      .set('Authorization', 'Bearer fdp_wrong')
      .send({ jsonrpc: '2.0', id: 1, method: 'ping' })
      .expect(401);
  });

  it('answers JSON-RPC requests with JSON', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/mcp')
      .set('Authorization', `Bearer ${TOKEN}`)
      .set('Accept', 'application/json, text/event-stream')
      .send({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2025-06-18',
          capabilities: {},
          clientInfo: { name: 'claude-code', version: '1' },
        },
      })
      .expect(200)
      .expect('Content-Type', /json/);
    expect(response.body).toMatchObject({
      jsonrpc: '2.0',
      id: 1,
      result: {
        protocolVersion: '2025-06-18',
        serverInfo: { name: 'fine-designer' },
      },
    });
    expect(server).toHaveBeenCalledWith(
      expect.objectContaining({ scope: 'READ', tokenId: 't' }),
    );
  });

  it('acknowledges notifications with 202 and no body', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/mcp')
      .set('Authorization', `Bearer ${TOKEN}`)
      .send({ jsonrpc: '2.0', method: 'notifications/initialized' })
      .expect(202);
    expect(response.text).toBe('');
  });

  it('offers no GET stream', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/mcp')
      .set('Authorization', `Bearer ${TOKEN}`)
      .expect(405);
    expect(response.headers.allow).toBe('POST');
  });

  it('refuses browser origins outside CORS_ORIGINS', async () => {
    await request(app.getHttpServer())
      .post('/api/mcp')
      .set('Authorization', `Bearer ${TOKEN}`)
      .set('Origin', 'http://evil.example')
      .send({ jsonrpc: '2.0', id: 1, method: 'ping' })
      .expect(403);
  });

  it('is absent when MCP_ENABLED is false', async () => {
    enabled = false;
    await request(app.getHttpServer())
      .post('/api/mcp')
      .set('Authorization', `Bearer ${TOKEN}`)
      .send({ jsonrpc: '2.0', id: 1, method: 'ping' })
      .expect(404);
  });
});
