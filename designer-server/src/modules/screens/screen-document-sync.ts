import { Prisma } from '@prisma/client';
import {
  convertLegacyScreen,
  withoutRetiredActions,
  type LegacyWidget,
} from '../../hmi-core';

export const designWidgetInclude = {
  definition: {
    select: { type: true, name: true, category: true, icon: true },
  },
  bindings: true,
  actions: { orderBy: [{ event: 'asc' }, { sortOrder: 'asc' }] },
} satisfies Prisma.WidgetInclude;

/**
 * Transition path for the legacy editor: a widget-list save also rewrites
 * the screen document (converted from the saved rows) in the same
 * transaction, so the document stays the single, current source for
 * preview, releases and the new editor. The revision is bumped so a
 * concurrent document editor gets a 409 instead of overwriting it.
 */
export async function syncScreenDocument(
  tx: Prisma.TransactionClient,
  screen: Prisma.ScreenGetPayload<{
    include: { widgets: { include: typeof designWidgetInclude } };
  }>,
) {
  const { document } = convertLegacyScreen(
    {
      id: screen.id,
      width: screen.width,
      height: screen.height,
      background: screen.background,
    },
    screen.widgets.map(
      (widget) =>
        ({
          ...widget,
          actions: withoutRetiredActions(widget.actions),
          createdAt: widget.createdAt,
        }) as unknown as LegacyWidget,
    ),
  );
  const current = await tx.screenDocumentRow.findUnique({
    where: { screenId: screen.id },
    select: { revision: true, document: true },
  });
  if (current) {
    // Keep the root id so document clients see the same tree identity.
    const previousRoot = (current.document as { rootId?: unknown }).rootId;
    if (typeof previousRoot === 'string' && previousRoot !== document.rootId) {
      const root = document.nodes[document.rootId];
      delete document.nodes[document.rootId];
      document.nodes[previousRoot] = { ...root, id: previousRoot };
      document.rootId = previousRoot;
    }
  }
  const revision = (current?.revision ?? 0) + 1;
  const json = { ...document, revision } as unknown as Prisma.InputJsonValue;
  await tx.screenDocumentRow.upsert({
    where: { screenId: screen.id },
    create: { screenId: screen.id, revision, document: json },
    update: { revision, document: json },
  });
}
