import { BadRequestException } from '@nestjs/common';
import type { DraftTag } from './agent-draft';
import type { AgentToolContext } from './agent-tools';
import { compactText } from './tag-roles';

/** Project tags as the draft sees them: stored ones, minus deleted, plus pending. */
export async function projectTags(
  context: AgentToolContext,
): Promise<DraftTag[]> {
  const key = 'tags';
  if (!context.cache.has(key))
    context.cache.set(
      key,
      await context.prisma.tag.findMany({
        where: { projectId: context.draft.screen.projectId },
        orderBy: { name: 'asc' },
        select: {
          id: true,
          name: true,
          address: true,
          dataType: true,
          access: true,
          unit: true,
          config: true,
          datasourceId: true,
        },
      }),
    );
  const stored = context.cache.get(key) as DraftTag[];
  const deleted = context.draft.deletedTagIds();
  const updates = new Map(
    context.draft.tagOperations
      .filter((item) => item.type === 'UPDATE_TAG')
      .map((item) => [
        item.tagId,
        item.type === 'UPDATE_TAG' ? item.patch : {},
      ]),
  );
  return [
    ...stored
      .filter((tag) => !deleted.has(tag.id))
      .map((tag) =>
        updates.has(tag.id) ? { ...tag, ...updates.get(tag.id) } : tag,
      ),
    ...context.draft.pendingTags.values(),
  ];
}

/**
 * A tag by id or by the name the user gave (case, accents and separators
 * ignored). Never a guess: no match or several matches is an error.
 */
export function findTag(
  tags: DraftTag[],
  ref: string,
  label: string,
): DraftTag {
  const byId = tags.find((tag) => tag.id === ref);
  if (byId) return byId;
  const exact = tags.filter((tag) => tag.name === ref.trim());
  if (exact.length === 1) return exact[0];
  const key = compactText(ref);
  const named = key ? tags.filter((tag) => compactText(tag.name) === key) : [];
  if (named.length === 1) return named[0];
  if (named.length > 1)
    throw new BadRequestException(
      `${label}: có ${named.length} tag khớp "${ref}": ${named
        .slice(0, 10)
        .map((tag) => tag.name)
        .join(', ')}. Hỏi người dùng tag nào.`,
    );
  const close = key
    ? tags
        .filter((tag) => compactText(tag.name).includes(key))
        .slice(0, 5)
        .map((tag) => tag.name)
    : [];
  throw new BadRequestException(
    `${label}: không có tag "${ref}".${close.length ? ` Tên gần giống: ${close.join(', ')}.` : ''} Hỏi người dùng; không tự chọn tag khác.`,
  );
}
