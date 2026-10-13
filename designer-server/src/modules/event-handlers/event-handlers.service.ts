import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  assertActionReferences,
  normalizeAction,
  sameScriptReference,
  withSortOrder,
  type ActionScope,
} from '../../common/validation/widget-actions';
import { PrismaService } from '../../database/prisma.service';
import {
  CreateEventHandlerDto,
  EventHandlerDto,
  ReplaceEventHandlersDto,
} from './dto/event-handler.dto';

type Tx = Prisma.TransactionClient;

const ORDER: Prisma.EventHandlerOrderByWithRelationInput[] = [
  { event: 'asc' },
  { sortOrder: 'asc' },
  { createdAt: 'asc' },
];

/**
 * Screen-level (SCREEN_OPEN, SCREEN_CLOSE, TIMER) and project-level
 * (RUNTIME_START, TAG_CHANGE) event handlers: the same ordered action chains
 * as widget actions, for events that belong to no widget.
 */
@Injectable()
export class EventHandlersService {
  constructor(private readonly prisma: PrismaService) {}

  /** Handlers of the project; `screenId` narrows to a screen, `null` to the project scope. */
  list(projectId: string, screenId?: string | null) {
    return this.prisma.eventHandler.findMany({
      where: {
        projectId,
        ...(screenId === undefined ? {} : { screenId }),
      },
      orderBy: ORDER,
    });
  }

  async create(projectId: string, dto: CreateEventHandlerDto) {
    const screenId = dto.screenId ?? null;
    return this.prisma.$transaction(async (tx) => {
      await this.assertScreen(tx, projectId, screenId);
      const normalized = await this.check(
        tx,
        projectId,
        screenId,
        [dto],
        new Map(),
      );
      const count = await tx.eventHandler.count({
        where: { projectId, screenId, event: normalized[0].event },
      });
      return tx.eventHandler.create({
        data: {
          ...this.data(normalized[0]),
          projectId,
          screenId,
          sortOrder: dto.sortOrder ?? count,
        },
      });
    });
  }

  async update(projectId: string, id: string, dto: EventHandlerDto) {
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.eventHandler.findFirst({
        where: { id, projectId },
      });
      if (!current) throw new NotFoundException('Event handler not found');
      const normalized = await this.check(
        tx,
        projectId,
        current.screenId,
        [{ ...dto, id }],
        new Map([[id, current]]),
      );
      return tx.eventHandler.update({
        where: { id },
        data: {
          ...this.data(normalized[0]),
          ...(dto.sortOrder === undefined ? {} : { sortOrder: dto.sortOrder }),
        },
      });
    });
  }

  async remove(projectId: string, id: string) {
    const result = await this.prisma.eventHandler.deleteMany({
      where: { id, projectId },
    });
    if (!result.count) throw new NotFoundException('Event handler not found');
    return { id };
  }

  /** Replaces the handlers of one scope in one transaction (the inspector saves the whole list). */
  async replace(projectId: string, dto: ReplaceEventHandlersDto) {
    const screenId = dto.screenId ?? null;
    return this.prisma.$transaction(async (tx) => {
      await this.assertScreen(tx, projectId, screenId);
      const previous = await tx.eventHandler.findMany({
        where: { projectId, screenId },
      });
      const normalized = withSortOrder(
        await this.check(
          tx,
          projectId,
          screenId,
          dto.handlers,
          new Map(previous.map((row) => [row.id, row])),
        ),
      );
      await tx.eventHandler.deleteMany({ where: { projectId, screenId } });
      if (normalized.length)
        await tx.eventHandler.createMany({
          data: normalized.map((handler) => ({
            ...this.data(handler),
            ...(handler.id ? { id: handler.id } : {}),
            projectId,
            screenId,
            sortOrder: handler.sortOrder,
          })),
        });
      return tx.eventHandler.findMany({
        where: { projectId, screenId },
        orderBy: ORDER,
      });
    });
  }

  private async assertScreen(
    tx: Tx,
    projectId: string,
    screenId: string | null,
  ) {
    if (!screenId) return;
    const screen = await tx.screen.findFirst({
      where: { id: screenId, projectId },
      select: { id: true },
    });
    if (!screen)
      throw new BadRequestException(
        'screenId must be a screen of this project',
      );
  }

  private async check(
    tx: Tx,
    projectId: string,
    screenId: string | null,
    handlers: readonly EventHandlerDto[],
    previous: ReadonlyMap<string, { action: string; config: unknown }>,
  ) {
    const scope: ActionScope = screenId ? 'screen' : 'project';
    const ids = new Set<string>();
    const normalized = handlers.map((handler, index) => {
      if (handler.id) {
        if (ids.has(handler.id))
          throw new BadRequestException(
            `Duplicate event handler id ${handler.id}`,
          );
        ids.add(handler.id);
      }
      return {
        ...normalizeAction(handler, scope, `Event handler ${index + 1}`),
        id: handler.id,
        sortOrder: handler.sortOrder,
        label: `Event handler ${index + 1}`,
      };
    });
    await assertActionReferences(
      tx,
      projectId,
      normalized.map((handler) => ({
        ...handler,
        unchanged: handler.id
          ? sameScriptReference(handler, previous.get(handler.id))
          : false,
      })),
    );
    return normalized;
  }

  private data(handler: {
    event: string;
    action: string;
    target: string | null;
    config: Record<string, unknown>;
  }) {
    return {
      event: handler.event,
      action: handler.action,
      target: handler.target,
      config: handler.config as Prisma.InputJsonValue,
    };
  }
}
