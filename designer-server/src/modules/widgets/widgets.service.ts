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
    return this.prisma.widget.findMany({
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
    });
  }

  async create(dto: CreateWidgetDto) {
    const type = this.normalizeType(dto.type);
    const definition = await this.requireActiveDefinition(type);
    await this.assertValidParent(dto.screenId, dto.parentWidgetId);

    await this.validateCode(dto.screenId, dto.config ?? {});
    return this.prisma.widget.create({
      data: {
        screenId: dto.screenId,
        type,
        name: dto.name.trim(),
        parentWidgetId: dto.parentWidgetId,
        ...this.createPosition(dto.position, definition),
        visible: dto.visible ?? true,
        locked: dto.locked ?? false,
        config: {
          ...this.jsonObject(definition.defaultConfig),
          ...(dto.config ?? {}),
        } as Prisma.InputJsonValue,
      },
      include: widgetInclude,
    });
  }

  findOne(id: string) {
    return this.prisma.widget.findUniqueOrThrow({
      where: { id },
      include: widgetInclude,
    });
  }

  async update(id: string, dto: UpdateWidgetDto) {
    const current = await this.prisma.widget.findUniqueOrThrow({
      where: { id },
      select: { screenId: true, type: true, config: true },
    });
    const type = dto.type ? this.normalizeType(dto.type) : current.type;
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
    return this.prisma.widget.update({
      where: { id },
      data,
      include: widgetInclude,
    });
  }

  remove(id: string) {
    return this.prisma.widget.delete({ where: { id } });
  }

  private async validateCode(
    screenId: string,
    config: Record<string, unknown>,
  ) {
    if (
      !config.htmlAssetId &&
      !config.scriptAssetId &&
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
    return type.trim().toUpperCase();
  }
}
