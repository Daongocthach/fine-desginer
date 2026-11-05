import type { PrismaClient } from '@prisma/client';
import { convertLegacyScreen, type LegacyWidget } from '../../src/hmi-core';
import type { DocumentsService } from '../../src/modules/hmi/documents.service';
import { PROJECT_ID, VIEWPORT } from './model';
export async function saveWidgets(
  prisma: PrismaClient,
  docs: DocumentsService,
  screenId: string,
  widgets: LegacyWidget[],
) {
  const loaded = await docs.load(screenId);
  const { document } = convertLegacyScreen(
    { id: screenId, ...VIEWPORT, background: 'transparent' },
    widgets,
  );
  const rootId = loaded.document.rootId;
  if (document.rootId !== rootId) {
    const root = document.nodes[document.rootId];
    delete document.nodes[document.rootId];
    document.nodes[rootId] = { ...root, id: rootId };
    document.rootId = rootId;
  }
  await docs.save(screenId, loaded.revision, document, undefined);
  const saved = await docs.load(screenId);
  const checked = await docs.check(PROJECT_ID, saved.document);
  const errors = checked.issues.filter((issue) => issue.severity === 'error');
  if (errors.length) throw new Error(JSON.stringify(errors));
  const count = await prisma.widget.count({ where: { screenId } });
  if (count !== widgets.length)
    throw new Error(`Projection count mismatch: ${count}/${widgets.length}`);
  return { widgets: count, issues: checked.issues };
}
