/**
 * Prisma CLI configuration (replaces the `prisma` key of package.json, which
 * Prisma 7 removes). With this file the CLI no longer reads `.env` by itself,
 * so it is loaded here; variables already set (Docker, CI) win over the file.
 */
import { config } from 'dotenv';
import { defineConfig } from 'prisma/config';

config({ quiet: true });

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
});
