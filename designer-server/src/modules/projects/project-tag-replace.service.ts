import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  designWidgetInclude,
  syncScreenDocument,
} from '../screens/screen-document-sync';

function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** `value` with every occurrence of tag id `from` replaced by `to` (ids are UUIDs). */
export function replaceTagId<T>(
  value: T,
  from: string,
  to: string,
): { value: T; changed: boolean } {
  const json = JSON.stringify(value);
  if (json === undefined) return { value, changed: false };
  const pattern = new RegExp(escapeRegExp(from), 'gi');
  if (!pattern.test(json)) return { value, changed: false };
  return { value: JSON.parse(json.replace(pattern, to)) as T, changed: true };
}

/**
 * Replaces a tag by another everywhere in a project: bindings (and formulas),
 * write actions, scripts, popup parameters, text templates and other widget
 * config, and event handlers. Changed screens get a new design version (open
 * designers are told to reload) and their screen document is rebuilt.
 */
@Injectable()
export class ProjectTagReplaceService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly audit?: AuditService,
  ) {}

  async replace(
    projectId: string,
    fromTagId: string,
    toTagId: string,
    actor?: { id: string; name: string },
  ) {
    if (fromTagId.toLowerCase() === toTagId.toLowerCase())
      throw new BadRequestException('Choose another tag');
    const tags = await this.prisma.tag.findMany({
      where: { projectId, id: { in: [fromTagId, toTagId] } },
      select: { id: true, name: true },
    });
    const from = tags.find((tag) => tag.id === fromTagId);
    const to = tags.find((tag) => tag.id === toTagId);
    if (!from || !to)
      throw new NotFoundException('Both tags must belong to the project');

    const result = await this.prisma.$transaction(
      async (tx) => {
        const screens = new Set<string>();
        let changes = 0;
        const widgets = await tx.widget.findMany({
          where: { screen: { projectId } },
          select: {
            id: true,
            screenId: true,
            config: true,
            bindings: { select: { id: true, tagId: true, config: true } },
            actions: { select: { id: true, target: true, config: true } },
          },
        });
        for (const widget of widgets) {
          const config = replaceTagId(widget.config, from.id, to.id);
          if (config.changed) {
            await tx.widget.update({
              where: { id: widget.id },
              data: { config: config.value as Prisma.InputJsonValue },
            });
            screens.add(widget.screenId);
            changes++;
          }
          for (const binding of widget.bindings) {
            const bindingConfig = replaceTagId(binding.config, from.id, to.id);
            const tagChanged = binding.tagId === from.id;
            if (!tagChanged && !bindingConfig.changed) continue;
            await tx.widgetBinding.update({
              where: { id: binding.id },
              data: {
                ...(tagChanged ? { tagId: to.id } : {}),
                ...(bindingConfig.changed
                  ? { config: bindingConfig.value as Prisma.InputJsonValue }
                  : {}),
              },
            });
            screens.add(widget.screenId);
            changes++;
          }
          for (const action of widget.actions) {
            const actionConfig = replaceTagId(action.config, from.id, to.id);
            const targetChanged =
              action.target?.toLowerCase() === from.id.toLowerCase();
            if (!targetChanged && !actionConfig.changed) continue;
            await tx.widgetAction.update({
              where: { id: action.id },
              data: {
                ...(targetChanged ? { target: to.id } : {}),
                ...(actionConfig.changed
                  ? { config: actionConfig.value as Prisma.InputJsonValue }
                  : {}),
              },
            });
            screens.add(widget.screenId);
            changes++;
          }
        }
        const handlers = await tx.eventHandler.findMany({
          where: { projectId },
          select: { id: true, target: true, config: true },
        });
        let handlerChanges = 0;
        for (const handler of handlers) {
          const config = replaceTagId(handler.config, from.id, to.id);
          const targetChanged =
            handler.target?.toLowerCase() === from.id.toLowerCase();
          if (!targetChanged && !config.changed) continue;
          await tx.eventHandler.update({
            where: { id: handler.id },
            data: {
              ...(targetChanged ? { target: to.id } : {}),
              ...(config.changed
                ? { config: config.value as Prisma.InputJsonValue }
                : {}),
            },
          });
          handlerChanges++;
        }
        for (const screenId of screens) {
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
        }
        return { changes, handlers: handlerChanges, screenIds: [...screens] };
      },
      { timeout: 60_000 },
    );
    this.audit?.log({
      action: 'tag.replace',
      projectId,
      userId: actor?.id,
      actor: actor?.name,
      target: from.id,
      detail: { from: from.name, to: to.name, ...result },
    });
    return result;
  }
}
