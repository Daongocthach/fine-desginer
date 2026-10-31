import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { Role } from '../../common/enums/role.enum';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { CreateProjectMemberDto } from './dto/create-project-member.dto';
import { UpdateProjectMemberDto } from './dto/update-project-member.dto';

const memberInclude = {
  user: {
    select: {
      id: true,
      username: true,
      displayName: true,
      role: true,
      status: true,
    },
  },
} satisfies Prisma.ProjectMemberInclude;

const PERMISSION_RANK: Record<string, number> = { VIEW: 1, EDIT: 2, ADMIN: 3 };
const CANDIDATE_LIMIT = 50;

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

  /** Active users that are not members yet, optionally filtered by username/display name. */
  findCandidates(projectId: string, search?: string) {
    const term = search?.trim();
    return this.prisma.user.findMany({
      where: {
        status: 'ACTIVE',
        memberships: { none: { projectId } },
        projects: { none: { id: projectId } },
        ...(term
          ? {
              OR: [
                { username: { contains: term, mode: 'insensitive' } },
                { displayName: { contains: term, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        username: true,
        displayName: true,
        role: true,
        status: true,
      },
      orderBy: [{ username: 'asc' }],
      take: CANDIDATE_LIMIT,
    });
  }

  async create(
    projectId: string,
    dto: CreateProjectMemberDto,
    actor: AuthUser,
  ) {
    await this.assertCanGrant(projectId, actor, dto);
    const user = await this.prisma.user.findFirst({
      where: { id: dto.userId, status: 'ACTIVE' },
      select: { id: true },
    });
    if (!user) throw new NotFoundException('Active user not found');
    try {
      return await this.prisma.projectMember.create({
        data: {
          projectId,
          userId: dto.userId,
          permission: dto.permission,
          canManageMembers: dto.canManageMembers ?? false,
        },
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
    if (dto.permission === undefined && dto.canManageMembers === undefined) {
      throw new BadRequestException('Nothing to update');
    }
    if (
      member.userId === project.ownerId &&
      dto.permission !== undefined &&
      dto.permission !== 'ADMIN'
    ) {
      throw new ConflictException('Project owner must keep ADMIN permission');
    }
    return this.prisma.projectMember.update({
      where: { id: memberId },
      data: {
        permission: dto.permission,
        canManageMembers: dto.canManageMembers,
      },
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

  /**
   * System ADMINs, the owner and project ADMINs grant anything. A member that
   * only has `canManageMembers` may add members up to their own permission and
   * cannot pass the member-management right on.
   */
  private async assertCanGrant(
    projectId: string,
    actor: AuthUser,
    dto: CreateProjectMemberDto,
  ) {
    if (actor.role === Role.ADMIN) return;
    const project = await this.prisma.project.findUniqueOrThrow({
      where: { id: projectId },
      select: {
        ownerId: true,
        members: {
          where: { userId: actor.id },
          select: { permission: true, canManageMembers: true },
        },
      },
    });
    if (project.ownerId === actor.id) return;
    const membership = project.members[0];
    if (membership?.permission === 'ADMIN') return;
    if (!membership?.canManageMembers) {
      throw new ForbiddenException('Insufficient project permission');
    }
    if (dto.canManageMembers) {
      throw new ForbiddenException(
        'Only project ADMINs can grant member management',
      );
    }
    if (
      (PERMISSION_RANK[dto.permission] ?? 0) >
      (PERMISSION_RANK[membership.permission] ?? 0)
    ) {
      throw new ForbiddenException(
        'Cannot grant a permission higher than your own',
      );
    }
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
