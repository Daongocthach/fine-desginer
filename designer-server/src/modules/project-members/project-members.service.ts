import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { CreateProjectMemberDto } from './dto/create-project-member.dto';
import { UpdateProjectMemberDto } from './dto/update-project-member.dto';

const memberInclude = {
  user: {
    select: {
      id: true,
      email: true,
      displayName: true,
      role: true,
      status: true,
    },
  },
} satisfies Prisma.ProjectMemberInclude;

@Injectable()
export class ProjectMembersService {
  constructor(private readonly prisma: PrismaService) {}

  findAll(projectId: string) {
    return this.prisma.projectMember.findMany({
      where: { projectId },
      include: memberInclude,
      orderBy: { createdAt: 'asc' },
    });
  }

  findCandidates(projectId: string) {
    return this.prisma.user.findMany({
      where: {
        status: 'ACTIVE',
        memberships: { none: { projectId } },
      },
      select: {
        id: true,
        email: true,
        displayName: true,
        role: true,
        status: true,
      },
      orderBy: [{ displayName: 'asc' }, { email: 'asc' }],
    });
  }

  async create(projectId: string, dto: CreateProjectMemberDto) {
    const user = await this.prisma.user.findFirst({
      where: { id: dto.userId, status: 'ACTIVE' },
      select: { id: true },
    });
    if (!user) throw new NotFoundException('Active user not found');
    try {
      return await this.prisma.projectMember.create({
        data: { projectId, userId: dto.userId, permission: dto.permission },
        include: memberInclude,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('User is already a project member');
      }
      throw error;
    }
  }

  async update(
    projectId: string,
    memberId: string,
    dto: UpdateProjectMemberDto,
  ) {
    const member = await this.requireMember(projectId, memberId);
    const project = await this.prisma.project.findUniqueOrThrow({
      where: { id: projectId },
      select: { ownerId: true },
    });
    if (member.userId === project.ownerId && dto.permission !== 'ADMIN') {
      throw new ConflictException('Project owner must keep ADMIN permission');
    }
    return this.prisma.projectMember.update({
      where: { id: memberId },
      data: { permission: dto.permission },
      include: memberInclude,
    });
  }

  async remove(projectId: string, memberId: string) {
    const member = await this.requireMember(projectId, memberId);
    const project = await this.prisma.project.findUniqueOrThrow({
      where: { id: projectId },
      select: { ownerId: true },
    });
    if (member.userId === project.ownerId) {
      throw new ConflictException('Project owner cannot be removed');
    }
    return this.prisma.projectMember.delete({ where: { id: memberId } });
  }

  private async requireMember(projectId: string, memberId: string) {
    const member = await this.prisma.projectMember.findFirst({
      where: { id: memberId, projectId },
      select: { id: true, userId: true },
    });
    if (!member) throw new NotFoundException('Project member not found');
    return member;
  }
}
