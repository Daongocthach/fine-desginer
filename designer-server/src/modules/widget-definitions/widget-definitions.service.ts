import {
  RETIRED_WIDGET_TYPES,
  isRetiredEquipmentType,
  retiredTargetType,
} from '../../hmi-core/retired-equipment';
import { isRemovedWidgetType, REMOVED_WIDGET_TYPES } from '../../hmi-core/runtime-retired';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { PrismaService } from '../../database/prisma.service';
import { CreateWidgetDefinitionDto } from './dto/create-widget-definition.dto';
import { ListWidgetDefinitionsQueryDto } from './dto/list-widget-definitions-query.dto';
import { UpdateWidgetDefinitionDto } from './dto/update-widget-definition.dto';

@Injectable()
export class WidgetDefinitionsService {
  constructor(private readonly prisma: PrismaService) {}

  findAll(user: AuthUser, query: ListWidgetDefinitionsQueryDto) {
    return this.prisma.widgetDefinition.findMany({
      where: {
        type: { notIn: [...RETIRED_WIDGET_TYPES, ...REMOVED_WIDGET_TYPES] },
        category: query.category,
        isActive:
          user.permissions?.includes('widgets.manage_catalog') &&
          query.includeInactive
            ? undefined
            : true,
      },
      orderBy: [{ category: 'asc' }, { sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  async findOne(type: string, user: AuthUser) {
    if (isRemovedWidgetType(type)) throw new NotFoundException('Widget type has been removed; use a popup screen');
    if (isRetiredEquipmentType(type))
      throw new NotFoundException(
        `Widget type has been replaced by ${retiredTargetType(type)}`,
      );
    const definition = await this.prisma.widgetDefinition.findUnique({
      where: { type: this.normalizeType(type) },
    });
    if (
      !definition ||
      (!definition.isActive &&
        !user.permissions?.includes('widgets.manage_catalog'))
    ) {
      throw new NotFoundException('Widget definition not found');
    }
    return definition;
  }

  async create(dto: CreateWidgetDefinitionDto) {
    if (isRemovedWidgetType(dto.type)) throw new ConflictException('Widget type has been removed; use a popup screen');
    if (isRetiredEquipmentType(dto.type))
      throw new ConflictException(
        `Widget type has been replaced by ${retiredTargetType(dto.type)}`,
      );
    try {
      return await this.prisma.widgetDefinition.create({
        data: {
          ...dto,
          type: this.normalizeType(dto.type),
          name: dto.name.trim(),
          description: dto.description?.trim() || null,
          icon: dto.icon?.trim() || null,
          defaultConfig: (dto.defaultConfig ?? {}) as Prisma.InputJsonValue,
          propertySchema: (dto.propertySchema ?? {}) as Prisma.InputJsonValue,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Widget type already exists');
      }
      throw error;
    }
  }

  update(type: string, dto: UpdateWidgetDefinitionDto) {
    if (isRemovedWidgetType(type)) throw new ConflictException('Widget type has been removed; use a popup screen');
    if (isRetiredEquipmentType(type))
      throw new ConflictException(
        `Widget type has been replaced by ${retiredTargetType(type)}`,
      );
    return this.prisma.widgetDefinition.update({
      where: { type: this.normalizeType(type) },
      data: {
        name: dto.name?.trim(),
        category: dto.category,
        description:
          dto.description === undefined
            ? undefined
            : dto.description.trim() || null,
        icon: dto.icon === undefined ? undefined : dto.icon.trim() || null,
        defaultWidth: dto.defaultWidth,
        defaultHeight: dto.defaultHeight,
        defaultConfig: dto.defaultConfig as Prisma.InputJsonValue,
        propertySchema: dto.propertySchema as Prisma.InputJsonValue,
        isActive: dto.isActive,
        sortOrder: dto.sortOrder,
      },
    });
  }

  async remove(type: string) {
    try {
      return await this.prisma.widgetDefinition.delete({
        where: { type: this.normalizeType(type) },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2003'
      ) {
        throw new ConflictException(
          'Widget definition is in use; deactivate it instead',
        );
      }
      throw error;
    }
  }

  private normalizeType(type: string) {
    return type.trim().toUpperCase();
  }
}
