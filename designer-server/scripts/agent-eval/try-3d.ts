import './env';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { AppModule } from '../../src/app.module';
import { PrismaService } from '../../src/database/prisma.service';
import { DesignerAgentService } from '../../src/modules/designer-agent/designer-agent.service';
import { AgentGatewayService } from '../../src/modules/designer-agent/agent-gateway.service';
import { ensureTags, resolveProject, resolveUser } from './setup';

async function main() {
  const prompt = process.argv[2];
  const out = process.argv[3];
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  const prisma = app.get(PrismaService, { strict: false });
  const agent = app.get(DesignerAgentService, { strict: false });
  const gateway = app.get(AgentGatewayService, { strict: false });
  const user = await resolveUser(prisma);
  const project = await resolveProject(prisma, user.id);
  await ensureTags(prisma, project.id);
  const status = await gateway.status();
  const screen = await prisma.screen.create({
    data: { projectId: project.id, name: `try3d_${Date.now().toString(36)}`, type: 'PAGE', width: 1280, height: 720 },
  });
  const conversation = await prisma.agentConversation.create({ data: { projectId: project.id, userId: user.id, title: 'try 3d' } });
  const t = Date.now();
  const proposal = await agent.chat(screen.id, user.id, {
    conversationId: conversation.id, requestId: randomUUID(), mode: 'auto', prompt,
    model: status.defaultModel, outlineFirst: false, revision: 0,
    draft: { screen: { name: screen.name }, widgets: [] }, skills: [],
  } as never);
  const models = await prisma.$queryRawUnsafe(`select 1`).catch(() => null);
  writeFileSync(out, JSON.stringify({ ms: Date.now() - t, model: status.defaultModel, project: project.id, screen: screen.id, proposal }, null, 2));
  await prisma.agentConversation.delete({ where: { id: conversation.id } }).catch(() => undefined);
  await prisma.screen.delete({ where: { id: screen.id } }).catch(() => undefined);
  void models;
  await app.close();
}
main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
