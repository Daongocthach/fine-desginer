import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { PrismaService } from '../../database/prisma.service';
import { TagMetadataCache } from '../datasources/tag-metadata-cache.service';
import { CreateTagDto } from './dto/create-tag.dto';
import { CreateTagItemDto, CreateTagsDto } from './dto/create-tags.dto';
import { UpdateTagDto } from './dto/update-tag.dto';

/** Tags belong to one project and read/write through a connection of that project. */
@Injectable()
export class TagsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tagMetadata: TagMetadataCache,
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
    await this.validateDatasource(dto.projectId, dto.datasourceId);
    try {
      const tag = await this.prisma.tag.create({
        data: this.tagData(dto.projectId, dto.datasourceId, dto),
      });
      this.tagMetadata.invalidate(tag.projectId);
      return tag;
    } catch (error) {
      this.handleCreateError(error);
    }
  }
  async createBulk(dto: CreateTagsDto) {
    await this.validateDatasource(dto.projectId, dto.datasourceId);
    try {
      const tags = await this.prisma.$transaction(
        dto.tags.map((tag) =>
          this.prisma.tag.create({
            data: this.tagData(dto.projectId, dto.datasourceId, tag),
          }),
        ),
      );
      this.tagMetadata.invalidate(dto.projectId);
      return tags;
    } catch (error) {
      this.handleCreateError(error);
    }
  }
  findOne(id: string) {
    return this.prisma.tag.findUniqueOrThrow({ where: { id } });
  }
  async update(id: string, dto: UpdateTagDto) {
    if (dto.datasourceId) {
      const { projectId } = await this.prisma.tag.findUniqueOrThrow({
        where: { id },
        select: { projectId: true },
      });
      await this.validateDatasource(projectId, dto.datasourceId);
    }
    const { metadata, ...data } = dto;
    if (data.name !== undefined) data.name = data.name.trim();
    try {
      const tag = await this.prisma.tag.update({
        where: { id },
        data: { ...data, config: metadata as Prisma.InputJsonValue },
      });
      this.tagMetadata.invalidate(tag.projectId);
      return tag;
    } catch (error) {
      this.handleCreateError(error);
    }
  }
  async remove(id: string) {
    const tag = await this.prisma.tag.delete({ where: { id } });
    this.tagMetadata.invalidate(tag.projectId);
    return tag;
  }
  private tagData(
    projectId: string,
    datasourceId: string,
    tag: CreateTagDto | CreateTagItemDto,
  ): Prisma.TagUncheckedCreateInput {
    const metadata = tag.metadata ?? {};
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
  private handleCreateError(error: unknown): never {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictException(
        'A tag with this OPC UA NodeId already exists in the project for this connection',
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
  /** Tags may only use a connection of their own project. */
  private async validateDatasource(projectId: string, id: string) {
    const row = await this.prisma.datasource.findFirst({
      where: { id, projectId },
      select: { id: true },
    });
    if (!row) throw new BadRequestException('Datasource not found');
  }
}
