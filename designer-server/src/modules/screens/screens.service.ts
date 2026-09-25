import { validateWidgetCode } from '../../common/validation/widget-code';
import {
  BadRequestException,
  ConflictException,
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
      const project = await tx.project.findUniqueOrThrow({
        where: { id: dto.projectId },
        select: { screenWidth: true, screenHeight: true },
      });
      if (dto.isStartup) {
        await tx.screen.updateMany({
          where: { projectId: dto.projectId, isStartup: true },
          data: { isStartup: false },
        });
      }
      return tx.screen.create({
        data: {
          ...this.createData(dto),
          width: project.screenWidth,
          height: project.screenHeight,
        },
      });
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
      return tx.screen.update({
        where: { id },
        data: {
          ...this.updateData(dto),
          designVersion: { increment: 1 },
        },
      });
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
    const bindings = this.prepareDesignBindings(widgets);
    const actions = this.prepareDesignActions(widgets);

    return this.prisma.$transaction(async (tx) => {
      const current = await tx.screen.findUnique({
        where: { id },
        select: { projectId: true, designVersion: true },
      });
      if (!current) throw new NotFoundException('Screen not found');

      const expectedVersion = dto.expectedVersion ?? current.designVersion;
      const claimed = await tx.screen.updateMany({
        where: { id, designVersion: expectedVersion },
        data: { designVersion: { increment: 1 } },
      });
      if (claimed.count !== 1) {
        throw new ConflictException(
          'Thiết kế đã được cập nhật ở phiên khác. Hãy tải lại màn hình trước khi lưu.',
        );
      }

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
        await validateWidgetCode(tx, current.projectId, widget.config ?? {});
        if (!definitionsByType.has(widget.type)) {
          throw new NotFoundException(
            `Active widget definition not found: ${widget.type}`,
          );
        }
      }

      if (bindings.length > 0) {
        const tags = await tx.tag.findMany({
          where: {
            id: { in: [...new Set(bindings.map((binding) => binding.tagId))] },
          },
          select: {
            id: true,
            datasource: {
              select: { gateway: { select: { projectId: true } } },
            },
          },
        });
        const tagsById = new Map(tags.map((tag) => [tag.id, tag]));
        for (const binding of bindings) {
          const tag = tagsById.get(binding.tagId);
          if (!tag) {
            throw new BadRequestException(
              `Binding tag not found: ${binding.tagId}`,
            );
          }
          if (tag.datasource.gateway.projectId !== current.projectId) {
            throw new BadRequestException(
              'Widget binding tag must belong to the same project',
            );
          }
        }
      }

      if (dto.screen) {
        await this.updateDesignScreen(tx, id, dto.screen);
      }

      // Delete first so removed widgets and dependent rows cannot survive a
      // JSON save. Supplied bindings/actions are recreated below atomically.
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

        if (bindings.length > 0) {
          await tx.widgetBinding.createMany({
            data: bindings.map((binding) => ({
              id: binding.id,
              widgetId: binding.widgetId,
              tagId: binding.tagId,
              property: binding.property,
              bindingType: binding.bindingType,
              config: binding.config as Prisma.InputJsonValue,
            })),
          });
        }

        if (actions.length > 0) {
          await tx.widgetAction.createMany({
            data: actions.map((action) => ({
              id: action.id,
              widgetId: action.widgetId,
              event: action.event,
              action: action.action,
              target: action.target,
              config: action.config as Prisma.InputJsonValue,
            })),
          });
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
    return this.prisma.$transaction(
      async (tx) => {
        const screen = await tx.screen.findUniqueOrThrow({
          where: { id },
          select: { projectId: true, isStartup: true },
        });
        const screenCount = await tx.screen.count({
          where: { projectId: screen.projectId },
        });

        if (screenCount <= 1) {
          throw new ConflictException(
            'A project must have at least one screen',
          );
        }

        if (screen.isStartup) {
          const nextStartup = await tx.screen.findFirstOrThrow({
            where: { projectId: screen.projectId, id: { not: id } },
            orderBy: { createdAt: 'asc' },
            select: { id: true },
          });
          await tx.screen.update({
            where: { id: nextStartup.id },
            data: { isStartup: true },
          });
        }

        return tx.screen.delete({ where: { id } });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  private createData(dto: CreateScreenDto): Prisma.ScreenUncheckedCreateInput {
    return {
      ...dto,
      name: dto.name.trim(),
      description: dto.description?.trim() || null,
      background: dto.background?.trim() || '#ffffff',
      config: (dto.config ?? {}) as Prisma.InputJsonValue,
    };
  }

  private updateData(dto: UpdateScreenDto): Prisma.ScreenUncheckedUpdateInput {
    const { width: _width, height: _height, ...screenData } = dto;
    return {
      ...screenData,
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
    const { width: _width, height: _height, ...screenData } = dto;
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
        ...screenData,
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

  private prepareDesignBindings(
    widgets: Array<ScreenDesignWidgetDto & { id: string }>,
  ) {
    const bindings: Array<{
      id: string;
      widgetId: string;
      tagId: string;
      property: string;
      bindingType: 'READ' | 'WRITE' | 'TWO_WAY';
      config: Record<string, unknown>;
    }> = [];
    for (const widget of widgets) {
      const properties = new Set<string>();
      for (const binding of widget.bindings ?? []) {
        const property = binding.property.trim();
        if (!property) {
          throw new BadRequestException('Binding property is required');
        }
        if (properties.has(property)) {
          throw new BadRequestException(
            `Duplicate binding property on widget: ${property}`,
          );
        }
        properties.add(property);
        bindings.push({
          id: binding.id ?? randomUUID(),
          widgetId: widget.id,
          tagId: binding.tagId,
          property,
          bindingType: binding.bindingType ?? 'READ',
          config: {
            ...(binding.config ?? binding.transform ?? {}),
            ...(binding.expression === undefined
              ? {}
              : { expression: binding.expression }),
          },
        });
      }
    }
    return bindings;
  }

  private prepareDesignActions(
    widgets: Array<ScreenDesignWidgetDto & { id: string }>,
  ) {
    return widgets.flatMap((widget) =>
      (widget.actions ?? []).map((action) => {
        const event = action.event.trim();
        const actionType = (action.action ?? action.type)?.trim();
        if (!event || !actionType) {
          throw new BadRequestException(
            'Widget action event and action are required',
          );
        }
        return {
          id: action.id ?? randomUUID(),
          widgetId: widget.id,
          event,
          action: actionType,
          target: action.target?.trim() || null,
          config: action.config ?? {},
        };
      }),
    );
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
