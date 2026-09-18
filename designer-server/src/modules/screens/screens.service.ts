import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { PrismaService } from '../../database/prisma.service';
import { CreateScreenDto } from './dto/create-screen.dto';
import {
  SaveScreenDesignDto,
  ScreenDesignMetadataDto,
  ScreenDesignWidgetDto,
} from './dto/save-screen-design.dto';
import { UpdateScreenDto } from './dto/update-screen.dto';

const designWidgetInclude = {
  definition: {
    select: { type: true, name: true, category: true, icon: true },
  },
  bindings: true,
  actions: true,
} satisfies Prisma.WidgetInclude;
@Injectable()
export class ScreensService {
  constructor(private readonly prisma: PrismaService) {}
  async findAll(user: AuthUser, projectId?: string) {
    const where: Prisma.ScreenWhereInput =
      user.role === Role.ADMIN
        ? {}
        : { project: { members: { some: { userId: user.id } } } };
    if (projectId) {
      where.projectId = projectId;
    }
    return this.prisma.screen.findMany({
      where,
      orderBy: [{ isStartup: 'desc' }, { createdAt: 'asc' }],
    });
  }
  async create(dto: CreateScreenDto) {
    return this.prisma.$transaction(async (tx) => {
      if (dto.isStartup) {
        await tx.screen.updateMany({
          where: { projectId: dto.projectId, isStartup: true },
          data: { isStartup: false },
        });
      }
      return tx.screen.create({ data: this.createData(dto) });
    });
  }
  findOne(id: string) {
    return this.prisma.screen.findUniqueOrThrow({
      where: { id },
      include: { widgets: true },
    });
  }
  async update(id: string, dto: UpdateScreenDto) {
    return this.prisma.$transaction(async (tx) => {
      if (dto.isStartup) {
        const current = await tx.screen.findUniqueOrThrow({
          where: { id },
          select: { projectId: true },
        });
        await tx.screen.updateMany({
          where: {
            projectId: current.projectId,
            isStartup: true,
            id: { not: id },
          },
          data: { isStartup: false },
        });
      }
      return tx.screen.update({ where: { id }, data: this.updateData(dto) });
    });
  }

  /**
   * Replaces a screen's editable document in one transaction.
   *
   * The replace semantics make JSON editing predictable: the submitted list
   * is the complete list of widgets after save. Existing widget IDs are kept
   * when supplied, while new widgets receive server-generated UUIDs.
   */
  async saveDesign(id: string, dto: SaveScreenDesignDto) {
    const widgets = this.prepareDesignWidgets(dto.widgets);

    return this.prisma.$transaction(async (tx) => {
      const current = await tx.screen.findUnique({
        where: { id },
        select: { projectId: true },
      });
      if (!current) throw new NotFoundException('Screen not found');

      const definitions = await tx.widgetDefinition.findMany({
        where: {
          type: { in: [...new Set(widgets.map((widget) => widget.type))] },
          isActive: true,
        },
      });
      const definitionsByType = new Map(
        definitions.map((definition) => [definition.type, definition]),
      );
      for (const widget of widgets) {
        if (!definitionsByType.has(widget.type)) {
          throw new NotFoundException(
            `Active widget definition not found: ${widget.type}`,
          );
        }
      }

      const screen = dto.screen
        ? await this.updateDesignScreen(tx, id, dto.screen)
        : await tx.screen.findUniqueOrThrow({ where: { id } });

      // Delete first so removed widgets and their bindings/actions cannot
      // survive a JSON save. The surrounding transaction keeps this atomic.
      await tx.widget.deleteMany({ where: { screenId: id } });
      if (widgets.length > 0) {
        await tx.widget.createMany({
          data: widgets.map((widget) => {
            const definition = definitionsByType.get(widget.type);
            if (!definition) {
              // The loop above guarantees this branch is unreachable, but it
              // keeps the data mapping type-safe if the query changes later.
              throw new NotFoundException(
                `Active widget definition not found: ${widget.type}`,
              );
            }
            return {
              id: widget.id,
              screenId: id,
              type: widget.type,
              name: widget.name,
              parentWidgetId: null,
              x: widget.position?.x ?? 0,
              y: widget.position?.y ?? 0,
              width: widget.position?.width ?? definition.defaultWidth,
              height: widget.position?.height ?? definition.defaultHeight,
              rotation: widget.position?.rotation ?? 0,
              zIndex: widget.position?.zIndex ?? 0,
              visible: widget.visible ?? true,
              locked: widget.locked ?? false,
              config: {
                ...this.jsonObject(definition.defaultConfig),
                ...(widget.config ?? {}),
              } as Prisma.InputJsonValue,
            };
          }),
        });

        // Insert all rows without parents first. This avoids depending on
        // payload order when a child appears before its parent in the JSON.
        for (const widget of widgets) {
          if (widget.parentWidgetId) {
            await tx.widget.update({
              where: { id: widget.id },
              data: { parentWidgetId: widget.parentWidgetId },
            });
          }
        }
      }

      return tx.screen.findUniqueOrThrow({
        where: { id },
        include: {
          widgets: {
            include: designWidgetInclude,
            orderBy: [{ zIndex: 'asc' }, { createdAt: 'asc' }],
          },
        },
      });
    });
  }
  remove(id: string) {
    return this.prisma.screen.delete({ where: { id } });
  }

  private createData(dto: CreateScreenDto): Prisma.ScreenUncheckedCreateInput {
    return {
      ...dto,
      name: dto.name.trim(),
      description: dto.description?.trim() || null,
      background: dto.background?.trim() || null,
      config: (dto.config ?? {}) as Prisma.InputJsonValue,
    };
  }

  private updateData(dto: UpdateScreenDto): Prisma.ScreenUncheckedUpdateInput {
    return {
      ...dto,
      name: dto.name?.trim(),
      description:
        dto.description === undefined
          ? undefined
          : dto.description.trim() || null,
      background:
        dto.background === undefined
          ? undefined
          : dto.background.trim() || null,
      config: dto.config as Prisma.InputJsonValue | undefined,
    };
  }

  private async updateDesignScreen(
    tx: Prisma.TransactionClient,
    id: string,
    dto: ScreenDesignMetadataDto,
  ) {
    if (dto.isStartup) {
      const current = await tx.screen.findUniqueOrThrow({
        where: { id },
        select: { projectId: true },
      });
      await tx.screen.updateMany({
        where: {
          projectId: current.projectId,
          isStartup: true,
          id: { not: id },
        },
        data: { isStartup: false },
      });
    }

    return tx.screen.update({
      where: { id },
      data: {
        ...dto,
        name: dto.name?.trim(),
        description:
          dto.description === undefined
            ? undefined
            : dto.description.trim() || null,
        type: dto.type?.trim().toUpperCase(),
        background:
          dto.background === undefined
            ? undefined
            : dto.background.trim() || null,
        config: dto.config as Prisma.InputJsonValue | undefined,
      },
    });
  }

  private prepareDesignWidgets(input: ScreenDesignWidgetDto[]) {
    const widgets = input.map((widget) => ({
      ...widget,
      id: widget.id ?? randomUUID(),
      type: widget.type.trim().toUpperCase(),
      name: widget.name.trim(),
    }));
    const ids = new Set<string>();
    for (const widget of widgets) {
      if (!widget.name)
        throw new BadRequestException('Widget name is required');
      if (ids.has(widget.id)) {
        throw new BadRequestException(`Duplicate widget id: ${widget.id}`);
      }
      ids.add(widget.id);
      this.assertValidPosition(widget);
    }

    for (const widget of widgets) {
      if (!widget.parentWidgetId) continue;
      if (
        widget.parentWidgetId === widget.id ||
        !ids.has(widget.parentWidgetId)
      ) {
        throw new BadRequestException(
          'Parent widget must belong to the submitted screen design',
        );
      }
    }
    this.assertNoWidgetCycles(widgets);
    return widgets;
  }

  private assertValidPosition(widget: ScreenDesignWidgetDto) {
    const position = widget.position;
    if (!position) return;
    if (
      (position.x !== undefined &&
        (!Number.isFinite(position.x) ||
          position.x < -1000000 ||
          position.x > 1000000)) ||
      (position.y !== undefined &&
        (!Number.isFinite(position.y) ||
          position.y < -1000000 ||
          position.y > 1000000)) ||
      (position.rotation !== undefined &&
        (!Number.isFinite(position.rotation) ||
          position.rotation < -36000 ||
          position.rotation > 36000)) ||
      (position.zIndex !== undefined &&
        (!Number.isInteger(position.zIndex) ||
          position.zIndex < -1000000 ||
          position.zIndex > 1000000))
    ) {
      throw new BadRequestException(
        'Widget position contains an invalid value',
      );
    }
    if (
      (position.width !== undefined &&
        (!Number.isFinite(position.width) ||
          position.width < 1 ||
          position.width > 100000)) ||
      (position.height !== undefined &&
        (!Number.isFinite(position.height) ||
          position.height < 1 ||
          position.height > 100000))
    ) {
      throw new BadRequestException(
        'Widget width and height must be between 1 and 100000',
      );
    }
  }

  private assertNoWidgetCycles(
    widgets: Array<ScreenDesignWidgetDto & { id: string }>,
  ) {
    const parentById = new Map(
      widgets.map((widget) => [widget.id, widget.parentWidgetId ?? null]),
    );
    for (const widget of widgets) {
      const visited = new Set<string>();
      let current: string | null | undefined = widget.id;
      while (current) {
        if (visited.has(current)) {
          throw new BadRequestException(
            'Widget hierarchy cannot contain cycles',
          );
        }
        visited.add(current);
        current = parentById.get(current);
      }
    }
  }

  private jsonObject(value: Prisma.JsonValue): Record<string, unknown> {
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  }
}
