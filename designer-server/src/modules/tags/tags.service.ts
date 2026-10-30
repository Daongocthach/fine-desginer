import {
  BadRequestException,
  ConflictException,
  Injectable,
  Optional,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { PrismaService } from '../../database/prisma.service';
import type { DriverTagInput } from '../datasources/drivers/datasource-driver';
import { STATIC_DRIVERS } from '../datasources/drivers/datasource-drivers';
import {
  INTERNAL_TYPE,
  isVariableDataType,
  VARIABLE_NAME_PATTERN,
  variableNameKey,
  variableValueKey,
} from '../datasources/internal/internal-variable';
import { InternalVariableStore } from '../datasources/internal/internal-variable-store.service';
import { isModbusType } from '../datasources/modbus/modbus.constants';
import { TagMetadataCache } from '../datasources/tag-metadata-cache.service';
import { CreateTagDto } from './dto/create-tag.dto';
import { CreateTagItemDto, CreateTagsDto } from './dto/create-tags.dto';
import { UpdateTagDto } from './dto/update-tag.dto';
import { deleteTagWithBindings } from './tag-binding-cleanup';

/** Tags belong to one project and read/write through a connection of that project. */
@Injectable()
export class TagsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tagMetadata: TagMetadataCache,
    @Optional() private readonly variables?: InternalVariableStore,
  ) {}
  findAll(user: AuthUser) {
    return this.prisma.tag.findMany({
      where:
        user.role === Role.ADMIN
          ? {}
          : { project: { members: { some: { userId: user.id } } } },
    });
  }
  async create(dto: CreateTagDto) {
    const type = await this.validateDatasource(dto.projectId, dto.datasourceId);
    const data = this.tagData(dto.projectId, dto.datasourceId, dto, type);
    if (uniqueTagNames(type))
      await this.assertNamesFree(dto.datasourceId, [data.name]);
    try {
      const tag = await this.prisma.tag.create({ data });
      this.tagMetadata.invalidate(tag.projectId);
      return tag;
    } catch (error) {
      this.handleCreateError(error, type);
    }
  }
  /** Creates every tag or none (one transaction). */
  async createBulk(dto: CreateTagsDto) {
    const type = await this.validateDatasource(dto.projectId, dto.datasourceId);
    const rows = dto.tags.map((tag, index) =>
      this.tagData(dto.projectId, dto.datasourceId, tag, type, index),
    );
    if (uniqueTagNames(type)) {
      const seen = new Map<string, number>();
      rows.forEach((row, index) => {
        const name = nameKey(row.name);
        const address = row.externalId;
        for (const key of [`n:${name}`, `a:${address}`]) {
          const first = seen.get(key);
          if (first !== undefined)
            throw new ConflictException({
              message: key.startsWith('n:')
                ? `Tags ${first + 1} and ${index + 1} have the same name`
                : `Tags ${first + 1} and ${index + 1} read the same address and type`,
              code: key.startsWith('n:')
                ? 'TAG_NAME_DUPLICATE'
                : 'MODBUS_TAG_DUPLICATE',
              index,
            });
          seen.set(key, index);
        }
      });
      await this.assertNamesFree(
        dto.datasourceId,
        rows.map((row) => row.name),
      );
    }
    try {
      const tags = await this.prisma.$transaction(
        rows.map((data) => this.prisma.tag.create({ data })),
      );
      this.tagMetadata.invalidate(dto.projectId);
      return tags;
    } catch (error) {
      this.handleCreateError(error, type);
    }
  }
  findOne(id: string) {
    return this.prisma.tag.findUniqueOrThrow({ where: { id } });
  }
  async update(id: string, dto: UpdateTagDto) {
    const current = await this.prisma.tag.findUniqueOrThrow({
      where: { id },
      select: {
        projectId: true,
        datasourceId: true,
        name: true,
        address: true,
        dataType: true,
        access: true,
        config: true,
        datasource: { select: { type: true } },
      },
    });
    const type = dto.datasourceId
      ? await this.validateDatasource(current.projectId, dto.datasourceId)
      : normalizeType(current.datasource?.type ?? '');
    const { metadata, ...data } = dto;
    if (data.name !== undefined) data.name = data.name.trim();
    let config = metadata as Prisma.InputJsonValue | undefined;
    const driver = STATIC_DRIVERS.for(type);
    if (driver?.normalizeTag) {
      // The whole tag is validated: a new type may not fit the old address.
      const normalized = driver.normalizeTag({
        address: data.address ?? current.address,
        dataType: data.dataType ?? current.dataType,
        access: data.access ?? current.access,
        metadata:
          metadata ?? (isRecord(current.config) ? current.config : undefined),
      });
      data.address = normalized.address;
      data.dataType = normalized.dataType;
      data.access = normalized.access;
      data.externalId = normalized.externalId;
      config = normalized.config as Prisma.InputJsonValue;
      if (
        driver.uniqueTagNames &&
        data.name !== undefined &&
        nameKey(data.name) !== nameKey(current.name)
      )
        await this.assertNamesFree(
          dto.datasourceId ?? current.datasourceId,
          [data.name],
          id,
        );
    }
    if (type === INTERNAL_TYPE) {
      // A variable is identified by its name; it has no address.
      const variable = this.variableTag(
        data.name ?? current.name,
        data.dataType ?? current.dataType,
      );
      Object.assign(data, variable, {
        access: data.access ?? current.access,
      });
    }
    try {
      const tag = await this.prisma.tag.update({
        where: { id },
        data: { ...data, config },
      });
      this.tagMetadata.invalidate(tag.projectId);
      return tag;
    } catch (error) {
      this.handleCreateError(error, type);
    }
  }
  /** Deletes a tag and removes the bindings to it from every screen document (see `deleteTagWithBindings`). */
  async remove(id: string) {
    const { tag, cleanup } = await deleteTagWithBindings(
      this.prisma,
      id,
      (tx) =>
        tx.tag.delete({
          where: { id },
          include: { datasource: { select: { type: true } } },
        }),
    );
    // The value of an internal variable goes with it.
    if (normalizeType(tag.datasource.type) === INTERNAL_TYPE)
      await this.variables?.remove(tag.datasourceId, [variableValueKey(id)]);
    this.tagMetadata.invalidate(tag.projectId);
    const { datasource: _datasource, ...row } = tag;
    return { ...row, cleanup };
  }
  private tagData(
    projectId: string,
    datasourceId: string,
    tag: CreateTagDto | CreateTagItemDto,
    type: string,
    index?: number,
  ): Prisma.TagUncheckedCreateInput {
    const metadata = tag.metadata ?? {};
    const normalized = this.driverTag(type, tag, index);
    if (normalized)
      return {
        projectId,
        datasourceId,
        externalId: normalized.externalId,
        name: this.tagName(tag.name, metadata, normalized.address),
        address: normalized.address,
        dataType: normalized.dataType,
        access: normalized.access,
        unit: tag.unit,
        config: normalized.config as Prisma.InputJsonValue,
      };
    if (type === INTERNAL_TYPE) {
      const name = tag.name?.trim() || tag.externalId.trim();
      return {
        projectId,
        datasourceId,
        ...this.variableTag(name, tag.dataType, index),
        access: tag.access ?? 'READ_WRITE',
        config: {},
      };
    }
    return {
      projectId,
      datasourceId,
      externalId: tag.externalId.trim(),
      name: this.tagName(tag.name, metadata, tag.externalId),
      address: tag.address.trim(),
      dataType: tag.dataType.trim().toUpperCase(),
      access: tag.access,
      unit: tag.unit,
      config: metadata as Prisma.InputJsonValue,
    };
  }
  /** Columns of an internal variable: externalId is its name key. */
  private variableTag(name: string, dataType: string, index?: number) {
    const prefix = index === undefined ? '' : `Tag ${index + 1}: `;
    const trimmed = name.trim();
    const type = dataType.trim().toUpperCase();
    if (!VARIABLE_NAME_PATTERN.test(trimmed))
      throw new BadRequestException({
        message: `${prefix}variable name must start with a letter or _ and contain only letters, digits, _ or .`,
        code: 'VARIABLE_NAME_INVALID',
        index,
      });
    if (!isVariableDataType(type))
      throw new BadRequestException({
        message: `${prefix}variable type must be NUMBER, STRING, BOOLEAN or JSON`,
        code: 'VARIABLE_TYPE_INVALID',
        index,
      });
    return {
      name: trimmed,
      address: trimmed,
      externalId: variableNameKey(trimmed),
      dataType: type,
    };
  }
  /** Columns of a tag whose protocol driver validates addresses; null otherwise. */
  private driverTag(type: string, tag: DriverTagInput, index?: number) {
    return STATIC_DRIVERS.for(type)?.normalizeTag?.(tag, index) ?? null;
  }

  /** Tag names unique per connection (case-insensitive), for drivers that ask for it. */
  private async assertNamesFree(
    datasourceId: string,
    names: string[],
    excludeId?: string,
  ) {
    const wanted = new Set(names.map(nameKey));
    const existing = await this.prisma.tag.findMany({
      where: {
        datasourceId,
        id: excludeId ? { not: excludeId } : undefined,
      },
      select: { name: true },
    });
    const taken = existing
      .map((tag) => tag.name)
      .filter((name) => wanted.has(nameKey(name)));
    if (taken.length)
      throw new ConflictException({
        message: `Tag names already used on this connection: ${taken.join(', ')}`,
        code: 'TAG_NAME_DUPLICATE',
        names: taken,
      });
  }
  private tagName(
    requestedName: string | undefined,
    metadata: Record<string, unknown>,
    externalId: string,
  ): string {
    const displayName =
      typeof metadata.displayName === 'string'
        ? metadata.displayName.trim()
        : '';
    const browseName =
      typeof metadata.browseName === 'string'
        ? metadata.browseName.replace(/^\d+:/, '').trim()
        : '';
    return (
      requestedName?.trim() ||
      displayName ||
      browseName ||
      externalId.trim()
    ).slice(0, 150);
  }
  private handleCreateError(error: unknown, type?: string): never {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      if (type === INTERNAL_TYPE)
        throw new ConflictException({
          message: 'A variable with this name already exists',
          code: 'VARIABLE_NAME_DUPLICATE',
        });
      throw new ConflictException(
        isModbusType(type ?? '')
          ? {
              message:
                'A tag with this Modbus address and data type already exists on this connection',
              code: 'MODBUS_TAG_DUPLICATE',
            }
          : 'A tag with this OPC UA NodeId already exists in the project for this connection',
      );
    }
    // Composite FK tags(project_id, datasource_id): a connection of another project.
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2003'
    ) {
      throw new BadRequestException('Datasource not found');
    }
    throw error;
  }
  /** Tags may only use a connection of their own project; returns its type. */
  private async validateDatasource(projectId: string, id: string) {
    const row = await this.prisma.datasource.findFirst({
      where: { id, projectId },
      select: { id: true, type: true },
    });
    if (!row) throw new BadRequestException('Datasource not found');
    return normalizeType(row.type ?? '');
  }
}

function uniqueTagNames(type: string): boolean {
  return STATIC_DRIVERS.for(type)?.uniqueTagNames ?? false;
}

function normalizeType(value: string): string {
  return value.trim().toUpperCase();
}

function nameKey(value: string): string {
  return value.normalize('NFKC').trim().toLowerCase();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}
