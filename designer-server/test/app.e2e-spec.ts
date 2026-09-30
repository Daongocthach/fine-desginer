import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/database/prisma.service';

// Keep the test app (with a stubbed database) off the shared dev Redis, where
// its tag collector would compete with the running server for poll cycles.
process.env.REDIS_URL = '';

describe('App (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue({})
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/health', async () => {
    await request(app.getHttpServer())
      .get('/api/health')
      .expect(200)
      .expect({ status: 'ok', service: 'fine-designer-server' });
  });

  it('GET /api/health/ai', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/health/ai')
      .expect(200);
    expect(res.body).toHaveProperty('connected');
    expect(res.body).toHaveProperty('models');
  });

  it('GET /api/health/redis', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/health/redis')
      .expect(200);
    expect(res.body).toHaveProperty('connected');
    expect(['up', 'down', 'disabled']).toContain(res.body.status);
  });
});
