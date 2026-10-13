import { Prisma, PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import {
  LEGACY_SCRIPT_KEYS,
  migrateLegacyScript,
  type ActionLike,
} from '../../hmi-core';
import {
  designWidgetInclude,
  syncScreenDocument,
} from './screen-document-sync';

export interface ScriptMigrationWidget {
  id: string;
  name: string;
  type: string;
  screenId: string;
  config: unknown;
  actions: ActionLike[];
}

export interface ScriptMigrationChange {
  screenId: string;
  widgetId: string;
  widgetName: string;
  removedKeys: string[];
  config: Record<string, unknown>;
  added: Array<{
    id: string;
    event: string;
    action: 'RUN_SCRIPT';
    target: null;
    config: Record<string, unknown>;
    sortOrder: number;
  }>;
}

/**
 * Changes that turn the legacy script keys of widget rows into RUN_SCRIPT
 * actions (same rules as the converter, see `migrateLegacyScript`). Pure:
 * running it again on the migrated rows plans nothing.
 */
export function planScriptMigration(
  widgets: readonly ScriptMigrationWidget[],
  newId: () => string = randomUUID,
): ScriptMigrationChange[] {
  const changes: ScriptMigrationChange[] = [];
  for (const widget of widgets) {
    const migration = migrateLegacyScript(widget, newId);
    if (!migration.changed) continue;
    const config = (widget.config ?? {}) as Record<string, unknown>;
    changes.push({
      screenId: widget.screenId,
      widgetId: widget.id,
      widgetName: widget.name,
      removedKeys: LEGACY_SCRIPT_KEYS.filter((key) => key in config),
      config: migration.config,
      added: migration.added.map((action) => ({
        id: action.id ?? newId(),
        event: String(action.event),
        action: 'RUN_SCRIPT' as const,
        target: null,
        config: action.config as Record<string, unknown>,
        sortOrder: action.sortOrder ?? 0,
      })),
    });
  }
  return changes;
}

type Db = Pick<PrismaClient, '$queryRaw' | 'widget' | '$transaction'>;

/**
 * Finds widgets with legacy script keys and plans (dry run) or applies the
 * migration. Applying writes per screen in one transaction: new actions,
 * cleaned config, a new design version (open editors reload) and the
 * re-synced screen document. Published releases are never touched.
 */
export async function migrateScriptActions(
  db: Db,
  options: { apply: boolean; projectId?: string },
): Promise<ScriptMigrationChange[]> {
  const rows = await db.$queryRaw<Array<{ id: string }>>`
    SELECT w.id FROM widgets w JOIN screens s ON s.id = w.screen_id
    WHERE w.config ?| array['scriptAssetId', 'scriptFunction', 'scriptEvent']
      AND (${options.projectId ?? null}::uuid IS NULL OR s.project_id = ${options.projectId ?? null}::uuid)`;
  if (!rows.length) return [];
  const widgets = await db.widget.findMany({
    where: { id: { in: rows.map((row) => row.id) } },
    select: {
      id: true,
      name: true,
      type: true,
      screenId: true,
      config: true,
      actions: true,
    },
  });
  const changes = planScriptMigration(
    widgets.map((widget) => ({
      ...widget,
      actions: widget.actions.map((action) => ({
        ...action,
        config: action.config,
      })),
    })),
  );
  if (!options.apply) return changes;
  const byScreen = new Map<string, ScriptMigrationChange[]>();
  for (const change of changes)
    byScreen.set(change.screenId, [
      ...(byScreen.get(change.screenId) ?? []),
      change,
    ]);
  for (const [screenId, list] of byScreen) {
    await db.$transaction(async (tx) => {
      for (const change of list) {
        await tx.widget.update({
          where: { id: change.widgetId },
          data: { config: change.config as Prisma.InputJsonValue },
        });
        if (change.added.length)
          await tx.widgetAction.createMany({
            data: change.added.map((action) => ({
              ...action,
              widgetId: change.widgetId,
              config: action.config as Prisma.InputJsonValue,
            })),
          });
      }
      await tx.screen.update({
        where: { id: screenId },
        data: { designVersion: { increment: 1 } },
      });
      const screen = await tx.screen.findUniqueOrThrow({
        where: { id: screenId },
        include: {
          widgets: {
            include: designWidgetInclude,
            orderBy: [{ zIndex: 'asc' }, { createdAt: 'asc' }],
          },
        },
      });
      await syncScreenDocument(tx, screen);
    });
  }
  return changes;
}
