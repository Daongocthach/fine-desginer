import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { PrismaService } from '../../database/prisma.service';
import { CreateTagDto } from './dto/create-tag.dto';
import { CreateTagItemDto, CreateTagsDto } from './dto/create-tags.dto';
import { UpdateTagDto } from './dto/update-tag.dto';
@Injectable()
export class TagsService {
  constructor(private readonly prisma: PrismaService) {}
  findAll(user: AuthUser) {
    return this.prisma.tag.findMany({
      where:
        user.role === Role.ADMIN
          ? {}
          : {
              datasource: {
                projectLinks: {
                  some: { project: { members: { some: { userId: user.id } } } },
                },
              },
            },
    });
  }
  async create(dto: CreateTagDto) {
    await this.validateDatasource(dto.projectId, dto.datasourceId);
    try {
      return await this.prisma.tag.create({
        data: this.tagData(dto.datasourceId, dto),
      });
    } catch (error) {
      this.handleCreateError(error);
    }
  }
  async createBulk(dto: CreateTagsDto) {
    await this.validateDatasource(dto.projectId, dto.datasourceId);
    try {
      return await this.prisma.$transaction(
        dto.tags.map((tag) =>
          this.prisma.tag.create({
            data: this.tagData(dto.datasourceId, tag),
          }),
        ),
      );
    } catch (error) {
      this.handleCreateError(error);
    }
  }
  findOne(id: string) {
    return this.prisma.tag.findUniqueOrThrow({ where: { id } });
  }
  async update(id: string, dto: UpdateTagDto) {
    const current = await this.prisma.tag.findUniqueOrThrow({
      where: { id },
      include: { datasource: { include: { projectLinks: true } } },
    });
    if (dto.datasourceId && current.datasource.projectLinks[0])
      await this.validateDatasource(
        current.datasource.projectLinks[0].projectId,
        dto.datasourceId,
      );
    const { metadata, ...data } = dto;
    return this.prisma.tag.update({
      where: { id },
      data: { ...data, config: metadata as Prisma.InputJsonValue },
    });
  }
  remove(id: string) {
    return this.prisma.tag.delete({ where: { id } });
  }
  private tagData(
    datasourceId: string,
    tag: CreateTagDto | CreateTagItemDto,
  ): Prisma.TagUncheckedCreateInput {
    const metadata = tag.metadata ?? {};
    return {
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
        'A tag with this OPC UA NodeId already exists in the datasource',
      );
    }
    throw error;
  }
  private async validateDatasource(projectId: string, id: string) {
    const row = await this.prisma.datasource.findUnique({
      where: { id },
      include: { projectLinks: true },
    });
    if (!row || !row.projectLinks.some((link) => link.projectId === projectId))
      throw new BadRequestException('Datasource must be linked to the project');
  }
}
