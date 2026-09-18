import { Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { PrismaService } from '../../database/prisma.service';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';

@Injectable()
export class ProjectsService {
  constructor(private readonly prisma: PrismaService) {}
  findAll(user: AuthUser) {
    return this.prisma.project.findMany({
      where:
        user.role === Role.ADMIN
          ? {}
          : { members: { some: { userId: user.id } } },
      include: {
        owner: { select: { id: true, displayName: true, email: true } },
        _count: { select: { members: true, gateways: true, screens: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }
  create(dto: CreateProjectDto, user: AuthUser) {
    return this.prisma.$transaction(async (tx) => {
      const project = await tx.project.create({
        data: { ...dto, name: dto.name.trim(), ownerId: user.id },
      });
      await tx.projectMember.create({
        data: { projectId: project.id, userId: user.id, permission: 'ADMIN' },
      });
      return project;
    });
  }
  findOne(id: string) {
    return this.prisma.project.findUniqueOrThrow({
      where: { id },
      include: {
        owner: { select: { id: true, displayName: true, email: true } },
        _count: { select: { members: true, gateways: true, screens: true } },
      },
    });
  }
  update(id: string, dto: UpdateProjectDto) {
    return this.prisma.project.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        description: dto.description?.trim(),
      },
    });
  }
  remove(id: string) {
    return this.prisma.project.delete({ where: { id } });
  }
  gateways(id: string) {
    return this.prisma.gateway.findMany({ where: { projectId: id } });
  }
  datasources(id: string) {
    return this.prisma.datasource.findMany({
      where: { gateway: { projectId: id } },
    });
  }
  tags(id: string) {
    return this.prisma.tag.findMany({
      where: { datasource: { gateway: { projectId: id } } },
    });
  }
  screens(id: string) {
    return this.prisma.screen.findMany({ where: { projectId: id } });
  }
}
