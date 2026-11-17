import * as express from 'express';
import * as request from 'supertest';
import { securityHeaders } from './security-headers';

function app() {
  const server = express();
  server.set('trust proxy', 1);
  server.use(securityHeaders());
  server.get('/', (_req, res) => res.send('ok'));
  return server;
}

describe('securityHeaders', () => {
  it('omits COOP and Origin-Agent-Cluster on plain HTTP to a LAN host', async () => {
    const res = await request(app()).get('/').set('Host', '192.168.8.56:9001');
    expect(res.headers['cross-origin-opener-policy']).toBeUndefined();
    expect(res.headers['origin-agent-cluster']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('sends COOP over HTTPS behind the proxy', async () => {
    const res = await request(app())
      .get('/')
      .set('Host', '192.168.8.56:18443')
      .set('X-Forwarded-Proto', 'https');
    expect(res.headers['cross-origin-opener-policy']).toBe('same-origin');
    expect(res.headers['origin-agent-cluster']).toBe('?1');
  });

  it('sends COOP on localhost', async () => {
    const res = await request(app()).get('/').set('Host', 'localhost:3000');
    expect(res.headers['cross-origin-opener-policy']).toBe('same-origin');
  });
});
