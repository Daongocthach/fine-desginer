/**
 * Stores a local GLB as a model asset of the agent-eval project (reuses an
 * asset of the same name unless --replace) and prints its URL.
 *
 *   npx ts-node --transpile-only scripts/agent-eval/store-model.ts <file.glb> <asset name> [--replace]
 */
import './env';
import 'reflect-metadata';
import { readFile } from 'fs/promises';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../../src/app.module';
import { PrismaService } from '../../src/database/prisma.service';
import { ModelAssetsService } from '../../src/modules/hmi/model-assets.service';
import { resolveProject, resolveUser } from './setup';

async function main() {
  const [file, name, flag] = process.argv.slice(2);
  if (!file || !name) throw new Error('usage: store-model.ts <file.glb> <asset name> [--replace]');
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  const prisma = app.get(PrismaService, { strict: false });
  const models = app.get(ModelAssetsService, { strict: false });
  const user = await resolveUser(prisma);
  const project = await resolveProject(prisma, user.id);
  const old = await prisma.projectAsset.findFirst({ where: { projectId: project.id, name, kind: 'MODEL3D' } });
  if (old && flag !== '--replace') console.log(old.url);
  else {
    if (old) await prisma.projectAsset.delete({ where: { id: old.id } });
    const asset = await models.store(project.id, name, new Uint8Array(await readFile(file)), 'medium', user.id);
    console.log(asset.url);
  }
  await app.close();
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  },
);
