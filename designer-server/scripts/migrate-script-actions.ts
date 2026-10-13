/**
 * One-off migration (S1-02): legacy widget script keys
 * (scriptAssetId / scriptFunction / scriptEvent) → RUN_SCRIPT widget actions.
 *
 *   pnpm migrate:script-actions                       # dry run: prints the changes, writes nothing
 *   pnpm migrate:script-actions -- --project <uuid>   # one project only
 *   pnpm migrate:script-actions -- --apply            # writes (back up the database first)
 *
 * Safe to run again: migrated widgets have no legacy keys and are skipped;
 * an equivalent RUN_SCRIPT action is never added twice. Published releases
 * are not changed; the runtime still reads the legacy keys of old snapshots.
 * Screens are also migrated on their next save, so running it is optional.
 */
import { PrismaClient } from '@prisma/client';
import { migrateScriptActions } from '../src/modules/screens/script-migration';

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes('--apply');
  const projectIndex = args.indexOf('--project');
  const projectId = projectIndex >= 0 ? args[projectIndex + 1] : undefined;
  const prisma = new PrismaClient();
  try {
    const changes = await migrateScriptActions(prisma, { apply, projectId });
    for (const change of changes) {
      const added =
        change.added
          .map(
            (action) => `${action.event} → ${String(action.config.function)}()`,
          )
          .join(', ') || 'no action (no function)';
      console.log(
        `${apply ? 'migrated' : 'would migrate'} screen=${change.screenId} widget=${change.widgetId} "${change.widgetName}": remove ${change.removedKeys.join('/')}; add ${added}`,
      );
    }
    console.log(
      `${changes.length} widget(s) ${apply ? 'migrated' : 'to migrate (dry run, nothing written; add --apply to write)'}`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
