import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { PrismaService } from '../../database/prisma.service';
import { CreateDatasourceDto } from './dto/create-datasource.dto';
import { UpdateDatasourceDto } from './dto/update-datasource.dto';
@Injectable()
export class DatasourcesService {
  constructor(private readonly prisma: PrismaService) {}
  findAll(user: AuthUser) {
    return this.prisma.datasource.findMany({
      where:
        user.role === Role.ADMIN
          ? {}
          : {
              gateway: { project: { members: { some: { userId: user.id } } } },
            },
    });
  }
  async create(dto: CreateDatasourceDto) {
    await this.validateGateway(dto.projectId, dto.gatewayId);
    const { projectId: _, ...data } = dto;
    return this.prisma.datasource.create({
      data: { ...data, config: dto.config as Prisma.InputJsonValue },
    });
  }
  findOne(id: string) {
    return this.prisma.datasource.findUniqueOrThrow({ where: { id } });
  }
  async update(id: string, dto: UpdateDatasourceDto) {
    const current = await this.prisma.datasource.findUniqueOrThrow({
      where: { id },
      include: { gateway: true },
    });
    if (dto.gatewayId)
      await this.validateGateway(current.gateway.projectId, dto.gatewayId);
    return this.prisma.datasource.update({
      where: { id },
      data: { ...dto, config: dto.config as Prisma.InputJsonValue },
    });
  }
  remove(id: string) {
    return this.prisma.datasource.delete({ where: { id } });
  }
  private async validateGateway(projectId: string, gatewayId?: string) {
    if (!gatewayId) return;
    const gateway = await this.prisma.gateway.findUnique({
      where: { id: gatewayId },
    });
    if (!gateway || gateway.projectId !== projectId)
      throw new BadRequestException('Gateway must belong to the same project');
  }
}
