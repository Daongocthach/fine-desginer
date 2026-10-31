/** Code a release runs (referenced scripts/HTML and their imports) and checks of event handler scripts. */
import {
  runScriptTarget,
  scriptFunctionNames,
  scriptImportGraph,
  type Issue,
} from '../../hmi-core';

type CodeAssetRow = { id: string; kind: string; name: string; source: string };
/**
 * Code assets a release needs: scripts called by RUN_SCRIPT (widget actions,
 * event handlers, legacy `scriptAssetId`), linked legacy HTML, and every
 * script they import (directly or not).
 */

export function releaseCodeAssets<T extends CodeAssetRow>(
  assets: readonly T[],
  widgets: ReadonlyArray<{
    config: unknown;
    actions?: ReadonlyArray<{ action: string; config: unknown }>;
  }>,
  handlers: ReadonlyArray<{ action: string; config: unknown }>,
): T[] {
  const used = new Set<string>();
  for (const widget of widgets) {
    const config = (widget.config ?? {}) as Record<string, unknown>;
    for (const key of ['scriptAssetId', 'htmlAssetId'])
      if (typeof config[key] === 'string') used.add(config[key] as string);
    for (const action of widget.actions ?? []) {
      const target = runScriptTarget(action);
      if (target) used.add(target.assetId);
    }
  }
  for (const handler of handlers) {
    const target = runScriptTarget(handler);
    if (target) used.add(target.assetId);
  }
  const scripts = assets.filter((asset) => asset.kind === 'SCRIPT');
  const { edges } = scriptImportGraph(scripts);
  const queue = [...used];
  while (queue.length) {
    const id = queue.pop()!;
    for (const next of edges.get(id) ?? [])
      if (!used.has(next)) {
        used.add(next);
        queue.push(next);
      }
  }
  return assets.filter((asset) => used.has(asset.id));
}
/** Publish errors of screen / project event handlers calling scripts. */

export function releaseHandlerIssues(
  handlers: ReadonlyArray<{
    id: string;
    screenId: string | null;
    event: string;
    action: string;
    config: unknown;
  }>,
  assets: readonly CodeAssetRow[],
  screens: ReadonlyArray<{ id: string; name: string }>,
): Issue[] {
  const issues: Issue[] = [];
  const scripts = new Map(
    assets
      .filter((asset) => asset.kind === 'SCRIPT')
      .map((asset) => [asset.id, asset]),
  );
  for (const handler of handlers) {
    const target = runScriptTarget(handler);
    if (!target) continue;
    const scope = handler.screenId
      ? (screens.find((screen) => screen.id === handler.screenId)?.name ??
        handler.screenId)
      : 'Project';
    const path = `${scope}: event handler ${handler.event}`;
    const asset = scripts.get(target.assetId);
    if (!asset)
      issues.push({
        path,
        message: `Script ${target.assetId} is not a script of this project`,
        severity: 'error',
      });
    else if (!scriptFunctionNames(asset.source).includes(target.function))
      issues.push({
        path,
        message: `Script "${asset.name}" does not export a function "${target.function}"`,
        severity: 'error',
      });
  }
  return issues;
}
