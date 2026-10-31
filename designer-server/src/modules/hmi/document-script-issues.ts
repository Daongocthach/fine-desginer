/** Checks the RUN_SCRIPT targets kept in legacy actions of a document (DocumentsService.check). */
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import {
  ScreenDocument,
  Issue,
  runScriptTarget,
  isUuid,
  scriptFunctionNames,
} from '../../hmi-core';

type Tx = Prisma.TransactionClient;

/** RUN_SCRIPT actions (kept in meta.legacyActions) must call an exported function of a script of the project. */
export async function documentScriptIssues(
  db: Tx | PrismaService,
  projectId: string,
  document: ScreenDocument,
  forRelease: boolean,
): Promise<Issue[]> {
  const calls: Array<{ path: string; assetId: string; fn: string }> = [];
  for (const node of Object.values(document.nodes)) {
    const kept = Array.isArray(node.meta?.legacyActions)
      ? node.meta.legacyActions
      : [];
    kept.forEach((item, index) => {
      const target =
        item && typeof item === 'object' && !Array.isArray(item)
          ? runScriptTarget(item as Record<string, unknown>)
          : undefined;
      if (target)
        calls.push({
          path: `nodes.${node.id}.meta.legacyActions[${index}]`,
          assetId: target.assetId,
          fn: target.function,
        });
    });
  }
  if (!calls.length) return [];
  const ids = [...new Set(calls.map((call) => call.assetId).filter(isUuid))];
  const assets = ids.length
    ? await db.projectCodeAsset.findMany({
        where: { id: { in: ids }, projectId, kind: 'SCRIPT' },
        select: { id: true, name: true, source: true },
      })
    : [];
  const byId = new Map(
    assets.map((asset) => [
      asset.id,
      { name: asset.name, names: new Set(scriptFunctionNames(asset.source)) },
    ]),
  );
  const severity = forRelease ? 'error' : 'warning';
  const issues: Issue[] = [];
  for (const call of calls) {
    const asset = byId.get(call.assetId);
    if (!asset)
      issues.push({
        path: call.path,
        message: `Script ${call.assetId} is not a script of this project`,
        severity,
      });
    else if (!asset.names.has(call.fn))
      issues.push({
        path: call.path,
        message: `Script "${asset.name}" does not export a function "${call.fn}"`,
        severity,
      });
  }
  return issues;
}
