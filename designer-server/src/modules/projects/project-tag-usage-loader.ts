import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { collectTagUsages, TagUsageReport } from './project-tag-usages';

/** Loads the screens, widgets and event handlers of a project and reports where its tags are used. */
export async function loadProjectTagUsages(
  prisma: PrismaService,
  projectId: string,
): Promise<TagUsageReport> {
  const [tags, screens, widgets, handlers] = await prisma.$transaction([
    prisma.tag.findMany({
      where: { projectId },
      select: { id: true },
      orderBy: { name: 'asc' },
    }),
    prisma.screen.findMany({
      where: { projectId },
      select: { id: true, name: true },
    }),
    prisma.widget.findMany({
      where: { screen: { projectId } },
      select: {
        id: true,
        name: true,
        type: true,
        screenId: true,
        config: true,
        bindings: {
          select: {
            tagId: true,
            property: true,
            bindingType: true,
            config: true,
          },
        },
        actions: {
          select: { event: true, action: true, target: true, config: true },
        },
      },
    }),
    prisma.eventHandler.findMany({
      where: { projectId },
      select: {
        id: true,
        screenId: true,
        event: true,
        action: true,
        target: true,
        config: true,
      },
    }),
  ]);
  return collectTagUsages(
    tags.map((tag) => tag.id),
    screens,
    widgets,
    handlers,
  );
}

/** Tag list filter by usage on screens and event handlers. */
export type TagUsageFilter = 'used' | 'unused';

/**
 * Narrows a tag list query to the used or unused tags of the project.
 * Unused ids are exact (tags nothing references), so "used" is their complement.
 */
export async function withTagUsageFilter(
  prisma: PrismaService,
  projectId: string,
  where: Prisma.TagWhereInput,
  usage?: TagUsageFilter,
): Promise<Prisma.TagWhereInput> {
  if (!usage) return where;
  const { unusedTagIds } = await loadProjectTagUsages(prisma, projectId);
  return {
    ...where,
    id: usage === 'unused' ? { in: unusedTagIds } : { notIn: unusedTagIds },
  };
}
