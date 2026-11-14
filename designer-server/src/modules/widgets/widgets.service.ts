import { migrateRetiredEquipment } from '../../hmi-core/retired-equipment';
import { isRemovedWidgetType } from '../../hmi-core/runtime-retired';
import { withoutRetiredActions } from '../../hmi-core/runtime-retired';
import {
  assertTextTemplateShape,
  assertTextTemplateTags,
} from '../../common/validation/text-template';
import { validateWidgetCode } from '../../common/validation/widget-code';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role, WidgetDefinition } from '@prisma/client';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { PrismaService } from '../../database/prisma.service';
import { CreateWidgetDto, WidgetPositionDto } from './dto/create-widget.dto';
import { UpdateWidgetDto } from './dto/update-widget.dto';

const widgetInclude = {
  definition: {
    select: { type: true, name: true, category: true, icon: true },
  },
  bindings: true,
  actions: true,
} satisfies Prisma.WidgetInclude;

@Injectable()
export class WidgetsService {
  constructor(private readonly prisma: PrismaService) {}

  findAll(user: AuthUser, screenId?: string) {
    return this.prisma.widget
      .findMany({
        where: {
          screenId,
          ...(user.role === Role.ADMIN
            ? {}
            : {
                screen: {
                  project: { members: { some: { userId: user.id } } },
                },
              }),
        },
        include: widgetInclude,
        orderBy: [{ zIndex: 'asc' }, { createdAt: 'asc' }],
      })
      .then((rows) =>
        rows.map((row) =>
          migrateRetiredEquipment({
            ...row,
            config: this.jsonObject(row.config),
            actions: withoutRetiredActions(row.actions),
          }),
        ),
      );
  }

  async create(dto: CreateWidgetDto) {
    dto = migrateRetiredEquipment(dto);
    const type = this.normalizeType(dto.type);
    const definition = await this.requireActiveDefinition(type);
    await this.assertValidParent(dto.screenId, dto.parentWidgetId);
    const position = this.createPosition(dto.position, definition);

    await this.validateCode(dto.screenId, dto.config ?? {});
    await this.validateTextTemplate(dto.screenId, dto.config);
    const [created] = await this.prisma.$transaction([
      this.prisma.widget.create({
        data: {
          screenId: dto.screenId,
          type,
          name: dto.name.trim(),
          parentWidgetId: dto.parentWidgetId,
          ...position,
          visible: dto.visible ?? true,
          locked: dto.locked ?? false,
          config: {
            ...this.jsonObject(definition.defaultConfig),
            ...(dto.config ?? {}),
          } as Prisma.InputJsonValue,
        },
        include: widgetInclude,
      }),
      this.bumpDesignVersion(dto.screenId),
    ]);
    return created;
  }

  findOne(id: string) {
    return this.prisma.widget
      .findUniqueOrThrow({
        where: { id },
        include: widgetInclude,
      })
      .then((row) =>
        migrateRetiredEquipment({
          ...row,
          config: this.jsonObject(row.config),
          actions: withoutRetiredActions(row.actions),
        }),
      );
  }

  async update(id: string, dto: UpdateWidgetDto) {
    const current = await this.prisma.widget.findUniqueOrThrow({
      where: { id },
      select: {
        screenId: true,
        type: true,
        config: true,
        parentWidgetId: true,
        x: true,
        y: true,
        width: true,
        height: true,
        rotation: true,
        zIndex: true,
      },
    });
    const type = this.normalizeType(dto.type ?? current.type);
    const definition = dto.type
      ? await this.requireActiveDefinition(type)
      : undefined;

    if (dto.parentWidgetId !== undefined) {
      await this.assertValidParent(current.screenId, dto.parentWidgetId, id);
    }

    const data: Prisma.WidgetUncheckedUpdateInput = {
      name: dto.name?.trim(),
      type: dto.type ? type : undefined,
      parentWidgetId: dto.parentWidgetId,
      visible: dto.visible,
      locked: dto.locked,
      ...this.updatePosition(dto.position),
    };


    if (dto.config !== undefined || definition) {
      data.config = {
        ...(definition
          ? this.jsonObject(definition.defaultConfig)
          : this.jsonObject(current.config)),
        ...(dto.config ?? {}),
      } as Prisma.InputJsonValue;
    }

    await this.validateCode(current.screenId, {
      ...this.jsonObject(current.config),
      ...(dto.config ?? {}),
    });
    await this.validateTextTemplate(current.screenId, dto.config);
    const [updated] = await this.prisma.$transaction([
      this.prisma.widget.update({
        where: { id },
        data,
        include: widgetInclude,
      }),
      this.bumpDesignVersion(current.screenId),
    ]);
    return updated;
  }

  async remove(id: string) {
    const { screenId } = await this.prisma.widget.findUniqueOrThrow({
      where: { id },
      select: { screenId: true },
    });
    const [removed] = await this.prisma.$transaction([
      this.prisma.widget.delete({ where: { id } }),
      this.bumpDesignVersion(screenId),
    ]);
    return removed;
  }

  /**
   * Any widget write outside the designer save makes open editors stale, so
   * their next full-screen save is rejected instead of undoing this write.
   */
  private bumpDesignVersion(screenId: string) {
    return this.prisma.screen.update({
      where: { id: screenId },
      data: { designVersion: { increment: 1 } },
      select: { id: true },
    });
  }

  private async validateCode(
    screenId: string,
    config: Record<string, unknown>,
  ) {
    if (
      !config.htmlAssetId &&
      !config.scriptAssetId &&
      config.htmlSource === undefined &&
      config.htmlFileName === undefined &&
      config.scriptEvent === undefined &&
      config.scriptFunction === undefined
    )
      return;
    const screen = await this.prisma.screen.findUniqueOrThrow({
      where: { id: screenId },
      select: { projectId: true },
    });
    await validateWidgetCode(this.prisma, screen.projectId, config);
  }

  /** Same text template rules as the screen design save. */
  private async validateTextTemplate(
    screenId: string,
    config: Record<string, unknown> | undefined,
  ) {
    if (config?.textTemplate === undefined) return;
    assertTextTemplateShape(config);
    const screen = await this.prisma.screen.findUniqueOrThrow({
      where: { id: screenId },
      select: { projectId: true },
    });
    await assertTextTemplateTags(this.prisma, screen.projectId, [config]);
  }

  private async requireActiveDefinition(type: string) {
    const definition = await this.prisma.widgetDefinition.findUnique({
      where: { type },
    });
    if (!definition || !definition.isActive) {
      throw new NotFoundException('Active widget definition not found');
    }
    return definition;
  }

  private async assertValidParent(
    screenId: string,
    parentWidgetId?: string | null,
    widgetId?: string,
  ) {
    if (!parentWidgetId) return;
    if (parentWidgetId === widgetId) {
      throw new BadRequestException('Widget cannot be its own parent');
    }

    let currentId: string | null = parentWidgetId;
    const visited = new Set<string>();
    while (currentId) {
      if (visited.has(currentId) || currentId === widgetId) {
        throw new BadRequestException('Widget hierarchy cannot contain cycles');
      }
      visited.add(currentId);
      const current: {
        screenId: string;
        parentWidgetId: string | null;
      } | null = await this.prisma.widget.findUnique({
        where: { id: currentId },
        select: { screenId: true, parentWidgetId: true },
      });
      if (!current || current.screenId !== screenId) {
        throw new BadRequestException(
          'Parent widget must belong to the same screen',
        );
      }
      currentId = current.parentWidgetId;
    }
  }


  private createPosition(
    value: WidgetPositionDto | undefined,
    definition: WidgetDefinition,
  ) {
    return {
      x: value?.x ?? 0,
      y: value?.y ?? 0,
      width: value?.width ?? definition.defaultWidth,
      height: value?.height ?? definition.defaultHeight,
      rotation: value?.rotation ?? 0,
      zIndex: value?.zIndex ?? 0,
    };
  }

  private updatePosition(value?: WidgetPositionDto) {
    return value
      ? {
          x: value.x,
          y: value.y,
          width: value.width,
          height: value.height,
          rotation: value.rotation,
          zIndex: value.zIndex,
        }
      : {};
  }

  private jsonObject(value: Prisma.JsonValue): Record<string, unknown> {
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  }

  private normalizeType(type: string) {
    const normalized = type.trim().toUpperCase();
    if (isRemovedWidgetType(normalized))
      throw new BadRequestException('Dialogs must be screens of type POPUP opened with OPEN_POPUP');
    return normalized;
  }
}
