import type { PrismaService } from '../../src/database/prisma.service';

/** Tags the two "named tag" cases refer to; created in the eval project. */
export const EVAL_TAGS = [
  { name: 'Tank1_Level', dataType: 'FLOAT', unit: '%' },
  { name: 'Pump1_Speed', dataType: 'FLOAT', unit: 'rpm' },
];

export async function resolveUser(prisma: PrismaService, username?: string) {
  const user = username
    ? await prisma.user.findUnique({ where: { username } })
    : await prisma.user.findFirst({
        where: { role: 'ADMIN', status: 'ACTIVE' },
        orderBy: { createdAt: 'asc' },
      });
  if (!user) throw new Error('Không tìm thấy user ADMIN trong DB (dùng --user).');
  return user;
}

/** The given project, or the project named "agent-eval" (created when missing). */
export async function resolveProject(
  prisma: PrismaService,
  userId: string,
  projectId?: string,
) {
  if (projectId) {
    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) throw new Error(`Không có project ${projectId}.`);
    return project;
  }
  const existing = await prisma.project.findFirst({ where: { name: 'agent-eval' } });
  if (existing) return existing;
  const created = await prisma.project.create({
    data: {
      name: 'agent-eval',
      description: 'Dự án đo chất lượng AI agent (scripts/agent-eval). Màn hình tạm được xóa sau mỗi lần chạy.',
      ownerId: userId,
    },
  });
  await prisma.projectLanguage.create({
    data: { projectId: created.id, locale: 'vi', displayName: 'Tiếng Việt', isDefault: true },
  });
  return created;
}

/** Idempotent: internal datasource and the named tags. */
export async function ensureTags(prisma: PrismaService, projectId: string) {
  let datasource = await prisma.datasource.findFirst({
    where: { projectId, externalId: 'agent-eval-internal' },
  });
  datasource ??= await prisma.datasource.create({
    data: {
      projectId,
      externalId: 'agent-eval-internal',
      name: 'agent-eval-internal',
      type: 'INTERNAL',
    },
  });
  for (const tag of EVAL_TAGS) {
    const found = await prisma.tag.findFirst({
      where: { datasourceId: datasource.id, name: tag.name },
    });
    if (!found)
      await prisma.tag.create({
        data: {
          projectId,
          datasourceId: datasource.id,
          externalId: tag.name,
          name: tag.name,
          address: tag.name,
          dataType: tag.dataType,
          unit: tag.unit,
          access: 'READ_WRITE',
        },
      });
  }
  const tags = await prisma.tag.findMany({ where: { projectId } });
  return new Map(tags.map((tag) => [tag.id, tag.name]));
}
