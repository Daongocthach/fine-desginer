import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { mockFixtures } from './src/mock/fixtures';

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'scada-api-mock',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (!req.url?.startsWith('/api/')) {
            return next();
          }

          res.setHeader('Content-Type', 'application/json');

          if (req.url.startsWith('/api/auth/me')) {
            return res.end(JSON.stringify(mockFixtures.authUser));
          }
          if (req.url.startsWith('/api/auth/login')) {
            return res.end(JSON.stringify({ accessToken: 'fake-harness-jwt-token', user: mockFixtures.authUser }));
          }
          if (req.url.startsWith('/api/auth/logout')) {
            return res.end(JSON.stringify({ status: 'ok' }));
          }
          if (req.url.startsWith('/api/aluminium-casting/realtime')) {
            return res.end(JSON.stringify(mockFixtures.aluminiumRealtime));
          }
          if (req.url.startsWith('/api/device-molds')) {
            return res.end(JSON.stringify(mockFixtures.deviceMolds));
          }
          if (req.url.startsWith('/api/sandcore/product-temperature-configs')) {
            return res.end(JSON.stringify(mockFixtures.sandcoreTemperatureConfigs));
          }
          if (req.url.startsWith('/api/sandcore/products')) {
            return res.end(JSON.stringify(mockFixtures.sandcoreProducts));
          }
          if (req.url.startsWith('/api/sandcore/running-products')) {
            return res.end(JSON.stringify(mockFixtures.sandcoreRunningProducts));
          }
          if (req.url.startsWith('/api/sandcore/realtime')) {
            return res.end(JSON.stringify(mockFixtures.sandcoreRealtime));
          }
          if (req.url.startsWith('/api/security/users')) {
            return res.end(JSON.stringify(mockFixtures.securityUsers));
          }
          if (req.url.startsWith('/api/security/roles')) {
            return res.end(JSON.stringify(mockFixtures.securityRoles));
          }

          res.statusCode = 404;
          res.end(JSON.stringify({ detail: 'Not found in harness mock' }));
        });
      },
    },
  ],
  resolve: {
    alias: [
      {
        find: /.*\/auth\/AuthContext(\.tsx)?$/,
        replacement: path.resolve(__dirname, 'src/auth/AuthContextStub.tsx'),
      },
    ],
  },
  server: {
    port: 5191,
    strictPort: true,
    host: '127.0.0.1',
  },
  publicDir: path.resolve(__dirname, 'public'),
});
