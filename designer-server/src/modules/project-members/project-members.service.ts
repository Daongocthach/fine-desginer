import { Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { PrismaService } from '../../database/prisma.service';
import { CreateProjectMemberDto } from './dto/create-project-member.dto';
import { UpdateProjectMemberDto } from './dto/update-project-member.dto';
@Injectable()
export class ProjectMembersService {
  constructor(private readonly prisma: PrismaService) {}
  findAll(user: AuthUser) {
    return this.prisma.projectMember.findMany({
      where:
        user.role === Role.ADMIN
          ? {}
          : { project: { members: { some: { userId: user.id } } } },
      include: {
        user: {
          select: { id: true, email: true, displayName: true, role: true },
        },
      },
    });
  }
  findOne(id: string) {
    return this.prisma.projectMember.findUniqueOrThrow({
      where: { id },
      include: {
        user: {
          select: { id: true, email: true, displayName: true, role: true },
        },
      },
    });
  }
  create(dto: CreateProjectMemberDto) {
    return this.prisma.projectMember.create({ data: dto });
  }
  update(id: string, dto: UpdateProjectMemberDto) {
    return this.prisma.projectMember.update({ where: { id }, data: dto });
  }
  remove(id: string) {
    return this.prisma.projectMember.delete({ where: { id } });
  }
}
