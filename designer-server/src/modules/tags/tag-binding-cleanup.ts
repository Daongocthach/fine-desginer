import { Prisma } from '@prisma/client';
import type { ScreenDocument } from '../../hmi-core';
import { PrismaService } from '../../database/prisma.service';

/** Bindings removed from screen documents when a tag is deleted. */
export interface TagBindingCleanup {
  bindings: number;
  screenIds: string[];
}

/**
 * Copy of `document` without the bindings to `tagId`, and how many were
 * removed (`removed: 0` returns the document unchanged). Only bindings go: a
 * formula variable, write target, script or popup parameter naming the tag
 * stays, so the logic around it is not silently changed; the designer lists
 * those as broken references to fix by hand.
 */
export function withoutTagBindings(
  document: ScreenDocument,
  tagId: string,
): { document: ScreenDocument; removed: number } {
  const id = tagId.toLowerCase();
  let removed = 0;
  const nodes: ScreenDocument['nodes'] = {};
  for (const [nodeId, node] of Object.entries(document.nodes)) {
    const bindings = Object.entries(node.bindings ?? {});
    const kept = bindings.filter(
      ([, binding]) => binding.tagId?.toLowerCase() !== id,
    );
    if (kept.length === bindings.length) {
      nodes[nodeId] = node;
      continue;
    }
    removed += bindings.length - kept.length;
    const { bindings: _bindings, ...rest } = node;
    nodes[nodeId] = kept.length
      ? { ...rest, bindings: Object.fromEntries(kept) }
      : rest;
  }
  return removed
    ? { document: { ...document, nodes }, removed }
    : { document, removed };
}

/**
 * Runs `deleteTag` and removes the bindings to the tag from the screen
 * documents that had any (the widget_bindings rows go by cascade), in one
 * transaction. Changed screens get a new document revision and design
 * version, so idle open designers reload them.
 */
export async function deleteTagWithBindings<T>(
  prisma: PrismaService,
  tagId: string,
  deleteTag: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<{ tag: T; cleanup: TagBindingCleanup }> {
  return prisma.$transaction(
    async (tx) => {
      const rows = await tx.widgetBinding.findMany({
        where: { tagId },
        select: { widget: { select: { screenId: true } } },
      });
      const tag = await deleteTag(tx);
      const cleanup: TagBindingCleanup = { bindings: 0, screenIds: [] };
      for (const screenId of new Set(rows.map((row) => row.widget.screenId))) {
        const row = await tx.screenDocumentRow.findUnique({
          where: { screenId },
          select: { revision: true, document: true },
        });
        if (!row) continue;
        const result = withoutTagBindings(
          row.document as unknown as ScreenDocument,
          tagId,
        );
        if (!result.removed) continue;
        const revision = row.revision + 1;
        await tx.screenDocumentRow.update({
          where: { screenId },
          data: {
            revision,
            document: {
              ...result.document,
              revision,
            } as unknown as Prisma.InputJsonValue,
          },
        });
        await tx.screen.update({
          where: { id: screenId },
          data: { designVersion: { increment: 1 } },
        });
        cleanup.screenIds.push(screenId);
        cleanup.bindings += result.removed;
      }
      return { tag, cleanup };
    },
    { timeout: 60_000 },
  );
}
