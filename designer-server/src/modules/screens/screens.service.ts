import { Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { PrismaService } from '../../database/prisma.service';
import { CreateScreenDto } from './dto/create-screen.dto';
import { UpdateScreenDto } from './dto/update-screen.dto';
@Injectable()
export class ScreensService {
  constructor(private readonly prisma: PrismaService) {}
  async findAll(user: AuthUser, projectId?: string) {
    const where: any =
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
    if (dto.isStartup) {
      await this.prisma.screen.updateMany({
        where: { projectId: dto.projectId, isStartup: true },
        data: { isStartup: false },
      });
    }
    return this.prisma.screen.create({ data: dto });
  }
  findOne(id: string) {
    return this.prisma.screen.findUniqueOrThrow({
      where: { id },
      include: { widgets: true },
    });
  }
  async update(id: string, dto: UpdateScreenDto) {
    if (dto.isStartup) {
      const current = await this.prisma.screen.findUnique({
        where: { id },
        select: { projectId: true },
      });
      if (current) {
        await this.prisma.screen.updateMany({
          where: { projectId: current.projectId, isStartup: true },
          data: { isStartup: false },
        });
      }
    }
    return this.prisma.screen.update({ where: { id }, data: dto });
  }
  remove(id: string) {
    return this.prisma.screen.delete({ where: { id } });
  }
}
