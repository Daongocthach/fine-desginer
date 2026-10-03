import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { textTemplateProblems, textTemplateTagIds } from '../../hmi-core';

/** Rejects a malformed `config.textTemplate` (shape only; the source is parsed by the designer). */
export function assertTextTemplateShape(
  config: Record<string, unknown> | undefined,
  widgetName?: string,
) {
  const problems = textTemplateProblems(config?.textTemplate);
  if (problems.length > 0) {
    throw new BadRequestException(
      `Invalid text template${widgetName ? ` on widget ${widgetName}` : ''}: ${problems.slice(0, 3).join('; ')}`,
    );
  }
}

/** Tags linked by the given configs' text templates must not belong to another project. */
export async function assertTextTemplateTags(
  db: Pick<Prisma.TransactionClient, 'tag'>,
  projectId: string,
  configs: ReadonlyArray<Record<string, unknown> | undefined>,
) {
  const tagIds = [
    ...new Set(configs.flatMap((config) => textTemplateTagIds(config))),
  ];
  if (tagIds.length === 0) return;
  const tags = await db.tag.findMany({
    where: { id: { in: tagIds } },
    select: { id: true, projectId: true },
  });
  const byId = new Map(tags.map((tag) => [tag.id, tag]));
  for (const tagId of tagIds) {
    const tag = byId.get(tagId);
    // A deleted tag only leaves a stale link (shown as "no data"); like document
    // validation this is no save error, otherwise autosave would fail after a tag delete.
    if (!tag) continue;
    if (tag.projectId !== projectId) {
      throw new BadRequestException(
        'Text template tag must belong to the same project',
      );
    }
  }
}
