import { Prisma } from '@prisma/client';
import type { Issue, ScreenDocument } from '../../hmi-core';

/** Both native document actions and actions retained for non-click events use screen targets. */
export async function documentScreenTargetIssues(
  db: Pick<Prisma.TransactionClient, 'screen'>,
  projectId: string,
  document: ScreenDocument,
  forRelease: boolean,
): Promise<Issue[]> {
  const targets: Array<{ path: string; target: string; popup: boolean }> = [];
  for (const node of Object.values(document.nodes)) {
    const legacy = Array.isArray(node.meta?.legacyActions)
      ? node.meta.legacyActions
      : [];
    for (const [index, raw] of [...(node.actions ?? []), ...legacy].entries()) {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
      const action = raw as {
        type?: unknown;
        action?: unknown;
        target?: unknown;
      };
      const name = String(action.action ?? action.type ?? '')
        .replace(/_/g, '')
        .toUpperCase();
      if (!['OPENPOPUP', 'NAVIGATE', 'NAVIGATESCREEN'].includes(name)) continue;
      targets.push({
        path: `nodes.${node.id}.actions.${index}.target`,
        target: String(action.target ?? ''),
        popup: name === 'OPENPOPUP',
      });
    }
  }
  if (!targets.length) return [];
  const screens = await db.screen.findMany({
    where: { id: { in: [...new Set(targets.map((item) => item.target))] } },
    select: { id: true, projectId: true, type: true },
  });
  const byId = new Map(screens.map((screen) => [screen.id, screen]));
  return targets.flatMap(({ path, target, popup }): Issue[] => {
    const screen = byId.get(target);
    const message = !screen
      ? `Target screen ${target} does not exist`
      : screen.projectId !== projectId
        ? `Target screen ${target} belongs to another project`
        : (screen.type === 'POPUP') !== popup
          ? `Target screen ${target} must be ${popup ? 'POPUP' : 'PAGE'}`
          : undefined;
    return message
      ? [
          {
            path,
            message,
            severity:
              screen?.projectId !== undefined && screen.projectId !== projectId
                ? 'error'
                : forRelease
                  ? 'error'
                  : 'warning',
          },
        ]
      : [];
  });
}
