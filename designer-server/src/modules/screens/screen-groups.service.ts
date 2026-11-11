import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import {
  CreateScreenGroupDto,
  UpdateScreenGroupDto,
} from './dto/screen-group.dto';
import { SaveScreenLayoutDto } from './dto/screen-layout.dto';

/** Screen groups of a project: nested groups, with screens in any group. */
@Injectable()
export class ScreenGroupsService {
  constructor(private readonly prisma: PrismaService) {}

  list(projectId: string) {
    return this.prisma.screenGroup.findMany({
      where: { projectId },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async create(projectId: string, dto: CreateScreenGroupDto) {
    const parentId = dto.parentId ?? null;
    if (parentId) {
      await this.requireGroup(projectId, parentId, 'Parent group not found');
    }
    const last = await this.prisma.screenGroup.findFirst({
      where: { projectId, parentId },
      orderBy: { sortOrder: 'desc' },
      select: { sortOrder: true },
    });
    return this.prisma.screenGroup.create({
      data: {
        projectId,
        parentId,
        name: dto.name.trim(),
        sortOrder: (last?.sortOrder ?? 0) + 1,
      },
    });
  }

  async update(projectId: string, groupId: string, dto: UpdateScreenGroupDto) {
    const result = await this.prisma.screenGroup.updateMany({
      where: { id: groupId, projectId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.collapsed !== undefined ? { collapsed: dto.collapsed } : {}),
      },
    });
    if (result.count === 0) throw new NotFoundException('Screen group not found');
    return this.prisma.screenGroup.findUniqueOrThrow({ where: { id: groupId } });
  }

  /**
   * Child groups move up to the deleted group's parent; its screens become
   * ungrouped (ON DELETE SET NULL). Nothing else is removed.
   */
  async remove(projectId: string, groupId: string) {
    const group = await this.requireGroup(projectId, groupId);
    await this.prisma.$transaction([
      this.prisma.screenGroup.updateMany({
        where: { projectId, parentId: groupId },
        data: { parentId: group.parentId },
      }),
      this.prisma.screenGroup.deleteMany({
        where: { id: groupId, projectId },
      }),
    ]);
    return { id: groupId };
  }

  /**
   * Saves the whole arrangement of a project's list in one transaction:
   * group tree (parent and order) and each screen's group and position.
   * Every id must belong to the project and the group tree must have no cycles.
   */
  async saveLayout(projectId: string, dto: SaveScreenLayoutDto) {
    const groupIds = dto.groups.map((group) => group.id);
    const screenIds = dto.screens.map((screen) => screen.id);
    if (new Set(screenIds).size !== screenIds.length) {
      throw new BadRequestException('Duplicate screen in layout');
    }
    if (new Set(groupIds).size !== groupIds.length) {
      throw new BadRequestException('Duplicate group in layout');
    }

    const existing = await this.prisma.screenGroup.findMany({
      where: { projectId },
      select: { id: true, parentId: true },
    });
    const knownGroups = new Map(existing.map((group) => [group.id, group.parentId]));
    const referencedGroupIds = [
      ...groupIds,
      ...dto.groups.map((group) => group.parentId).filter((id): id is string => Boolean(id)),
      ...dto.screens.map((screen) => screen.groupId).filter((id): id is string => Boolean(id)),
    ];
    if (referencedGroupIds.some((id) => !knownGroups.has(id))) {
      throw new BadRequestException('Group does not belong to this project');
    }

    // The parent of each group after the save, to reject cycles before writing anything.
    const parentAfterSave = new Map(knownGroups);
    for (const group of dto.groups) parentAfterSave.set(group.id, group.parentId);
    if (hasCycle(parentAfterSave)) {
      throw new BadRequestException('Group cannot be nested inside itself');
    }

    const projectScreenCount = await this.prisma.screen.count({
      where: { projectId, id: { in: screenIds } },
    });
    if (projectScreenCount !== screenIds.length) {
      throw new BadRequestException('Screen does not belong to this project');
    }

    await this.prisma.$transaction([
      ...dto.groups.map((group) =>
        this.prisma.screenGroup.update({
          where: { id: group.id },
          data: { parentId: group.parentId, sortOrder: group.sortOrder },
        }),
      ),
      ...dto.screens.map((screen) =>
        this.prisma.screen.update({
          where: { id: screen.id },
          data: { groupId: screen.groupId, sortOrder: screen.sortOrder },
        }),
      ),
    ]);
    return { saved: true };
  }

  private async requireGroup(projectId: string, groupId: string, message = 'Screen group not found') {
    const group = await this.prisma.screenGroup.findFirst({
      where: { id: groupId, projectId },
      select: { id: true, parentId: true },
    });
    if (!group) throw new NotFoundException(message);
    return group;
  }
}

/** True when following parent links from some group never ends (a group inside itself). */
function hasCycle(parentOf: Map<string, string | null>): boolean {
  for (const start of parentOf.keys()) {
    const seen = new Set<string>([start]);
    let current = parentOf.get(start) ?? null;
    while (current) {
      if (seen.has(current)) return true;
      seen.add(current);
      current = parentOf.get(current) ?? null;
    }
  }
  return false;
}
