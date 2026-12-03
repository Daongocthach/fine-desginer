/**
 * Run BEFORE the remove_popup_widget Prisma/SQL migration, with editors stopped.
 * node -r ts-node/register scripts/migrate-popup-widgets.ts --dry-run
 * node -r ts-node/register scripts/migrate-popup-widgets.ts --apply [--project UUID]
 * Defaults to dry-run. Draft documents only; old immutable releases need republishing.
 * Uses a minimal Nest context: no collectors, startup scripts or release workers.
 */
import 'reflect-metadata';
import 'dotenv/config';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../src/database/prisma.service';
import { ComponentLibraryService } from '../src/modules/hmi/component-library.service';
import { DocumentsService } from '../src/modules/hmi/documents.service';
import {
  extractPopupScreens,
  migratePopupEventHandler,
} from '../src/modules/screens/popup-widget-migration';
import type { ScreenDocument } from '../src/hmi-core/types';

@Module({ providers: [PrismaService, ComponentLibraryService, DocumentsService] })
class MigrationModule {}

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes('--apply');
  if (apply && args.includes('--dry-run')) throw new Error('Choose --apply or --dry-run');
  const projectIndex = args.indexOf('--project');
  const projectId = projectIndex >= 0 ? args[projectIndex + 1] : undefined;
  if (projectIndex >= 0 && !projectId) throw new Error('--project requires a UUID');
  const known = args.filter((_arg, index) => index !== projectIndex + 1 || projectIndex < 0);
  if (known.some((arg) => !['--apply', '--dry-run', '--project'].includes(arg)))
    throw new Error('Unknown argument');
  // Never print the connection string or Prisma errors containing credentials.
  const host = new URL(process.env.DATABASE_URL ?? '').hostname;
  if (!['localhost', '127.0.0.1', '[::1]', '::1'].includes(host))
    throw new Error('This migration only accepts a local database');
  const app = await NestFactory.createApplicationContext(MigrationModule, { logger: false });
  try {
    const prisma = app.get(PrismaService);
    const components = app.get(ComponentLibraryService);
    const projects = await prisma.project.findMany({
      where: projectId ? { id: projectId } : {},
      select: { id: true, name: true, ownerId: true },
      orderBy: { id: 'asc' },
    });
    let total = 0;
    for (const project of projects) {
      const screens = await prisma.screen.findMany({
        where: { projectId: project.id }, include: { document: true }, orderBy: { id: 'asc' },
      });
      const plan = extractPopupScreens(screens.filter((screen) => screen.document).map((screen) => ({
        id: screen.id, document: screen.document!.document as unknown as ScreenDocument,
      })));
      if (!plan.popups.length) continue;
      total += plan.popups.length;
      for (const popup of plan.popups)
        console.log(`${apply ? 'migrate' : 'would migrate'} project=${project.name} source=${popup.sourceScreenId} node=${popup.sourceNodeId} screen=${popup.id} name=${JSON.stringify(popup.name)} size=${popup.width}x${popup.height} nodes=${popup.movedNodeIds.length}`);
      if (!apply) continue;
      await prisma.$transaction(async (tx) => {
        // Bind DocumentsService.save to this transaction; its nested callback uses
        // the same client, so screens, documents, projections and handlers commit together.
        const bound = new Proxy(prisma, {
          get: (_target, property) => property === '$transaction'
            ? (callback: (db: Prisma.TransactionClient) => Promise<unknown>) => callback(tx)
            : Reflect.get(tx, property),
        });
        const documents = new DocumentsService(bound, components);
        const movedIds = plan.popups.flatMap((popup) => popup.movedNodeIds);
        const translations = await tx.widgetTranslation.findMany({ where: { widgetId: { in: movedIds } } });
        for (const popup of plan.popups) {
          const source = screens.find((screen) => screen.id === popup.sourceScreenId)!;
          await tx.screen.create({ data: {
            id: popup.id, projectId: project.id, name: popup.name,
            type: 'POPUP', width: popup.width, height: popup.height, background: 'transparent',
            groupId: source.groupId, config: popup.config as Prisma.InputJsonValue,
          } });
        }
        // All target screens now exist. Save source drafts first so UUIDs can
        // move between projections without violating the global widget PK.
        for (const source of plan.sources) {
          const previous = screens.find((screen) => screen.id === source.id)!;
          if (JSON.stringify(previous.document!.document) === JSON.stringify(source.document)) continue;
          await documents.save(source.id, previous.document!.revision, source.document, project.ownerId);
        }
        for (const popup of plan.popups)
          await documents.importDocument(tx, project.id, popup.id, popup.document, project.ownerId);
        // Restore manual translations removed by the source projection's cascade.
        for (const translation of translations) {
          const popup = plan.popups.find((item) => item.nodeIds.has(translation.widgetId));
          const widgetId = popup?.nodeIds.get(translation.widgetId) ?? translation.widgetId;
          const restored = { ...translation, widgetId };
          const exists = await tx.widget.findUnique({ where: { id: widgetId }, select: { id: true } });
          if (!exists) continue;
          await tx.widgetTranslation.upsert({
            where: { widgetId_property_locale: {
              widgetId, property: translation.property, locale: translation.locale,
            } }, create: restored, update: restored,
          });
        }
        const handlers = await tx.eventHandler.findMany({ where: { projectId: project.id } });
        for (const handler of handlers) {
          const next = migratePopupEventHandler(handler, plan.popups, plan.targets);
          if (JSON.stringify(next) !== JSON.stringify(handler))
            await tx.eventHandler.update({ where: { id: handler.id }, data: {
              target: next.target, screenId: next.screenId, config: next.config as Prisma.InputJsonValue,
            } });
        }
        // Scripts open popups by id (`ctx.openPopup('<widget id>')`): point them at the new screens.
        const assets = await tx.projectCodeAsset.findMany({ where: { projectId: project.id } });
        for (const asset of assets) {
          let source = asset.source;
          for (const [from, to] of plan.targets) source = source.split(from).join(to);
          if (source !== asset.source)
            await tx.projectCodeAsset.update({
              where: { id: asset.id }, data: { source, revision: { increment: 1 } },
            });
        }
      }, { timeout: 120_000, isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    }
    console.log(`${total} popup(s); ${apply ? 'applied atomically per project' : 'dry run: nothing written'}`);
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  const safe = error instanceof Error && !error.message.includes('prisma') && !error.message.includes('://');
  console.error(safe ? error.message : 'Migration failed; transaction rolled back. Check local database connectivity and document validation.');
  process.exitCode = 1;
});
