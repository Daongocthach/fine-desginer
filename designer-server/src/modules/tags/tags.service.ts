import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { PrismaService } from '../../database/prisma.service';
import { CreateTagDto } from './dto/create-tag.dto';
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
                gateway: {
                  project: { members: { some: { userId: user.id } } },
                },
              },
            },
    });
  }
  async create(dto: CreateTagDto) {
    await this.validateDatasource(dto.projectId, dto.datasourceId);
    const { projectId: _, metadata, ...data } = dto;
    return this.prisma.tag.create({
      data: { ...data, config: (metadata ?? {}) as Prisma.InputJsonValue },
    });
  }
  findOne(id: string) {
    return this.prisma.tag.findUniqueOrThrow({ where: { id } });
  }
  async update(id: string, dto: UpdateTagDto) {
    const current = await this.prisma.tag.findUniqueOrThrow({
      where: { id },
      include: { datasource: { include: { gateway: true } } },
    });
    if (dto.datasourceId)
      await this.validateDatasource(
        current.datasource.gateway.projectId,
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
  private async validateDatasource(projectId: string, id: string) {
    const row = await this.prisma.datasource.findUnique({
      where: { id },
      include: { gateway: true },
    });
    if (!row || row.gateway.projectId !== projectId)
      throw new BadRequestException(
        'Datasource must belong to the same project',
      );
  }
}
