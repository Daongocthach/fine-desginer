import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import {
  CreateProjectCodeDto,
  UpdateProjectCodeDto,
} from './dto/project-code.dto';

@Injectable()
export class ProjectCodeService {
  constructor(private readonly prisma: PrismaService) {}

  async list(projectId: string) {
    const [assets, widgets] = await Promise.all([
      this.prisma.projectCodeAsset.findMany({
        where: { projectId },
        orderBy: { name: 'asc' },
      }),
      this.prisma.widget.findMany({
        where: { screen: { projectId } },
        select: {
          id: true,
          name: true,
          screenId: true,
          config: true,
          screen: { select: { name: true } },
        },
      }),
    ]);
    return assets.map((asset) => ({
      ...asset,
      usages: widgets
        .filter((widget) => {
          const config = widget.config as Record<string, unknown> | null;
          return (
            config?.htmlAssetId === asset.id ||
            config?.scriptAssetId === asset.id
          );
        })
        .map((widget) => ({
          widgetId: widget.id,
          widgetName: widget.name,
          screenId: widget.screenId,
          screenName: widget.screen.name,
        })),
    }));
  }

  async create(projectId: string, dto: CreateProjectCodeDto) {
    try {
      return await this.prisma.projectCodeAsset.create({
        data: {
          projectId,
          kind: dto.kind,
          name: dto.name.trim(),
          source: dto.source,
        },
      });
    } catch (error) {
      this.rethrow(error);
    }
  }

  async update(projectId: string, id: string, dto: UpdateProjectCodeDto) {
    const current = await this.prisma.projectCodeAsset.findFirst({
      where: { id, projectId },
    });
    if (!current) throw new NotFoundException('Code asset not found');
    if (current.kind !== dto.kind)
      throw new ConflictException('Code kind cannot be changed');
    try {
      const result = await this.prisma.projectCodeAsset.updateMany({
        where: { id, projectId, revision: dto.revision },
        data: {
          name: dto.name.trim(),
          source: dto.source,
          revision: { increment: 1 },
        },
      });
      if (!result.count)
        throw new ConflictException(
          'Code was changed by another editor. Reload before saving.',
        );
      return this.prisma.projectCodeAsset.findUniqueOrThrow({ where: { id } });
    } catch (error) {
      this.rethrow(error);
    }
  }

  async remove(projectId: string, id: string) {
    // A referenced asset cannot be removed through the code manager.
    const asset = (await this.list(projectId)).find((item) => item.id === id);
    if (!asset) throw new NotFoundException('Code asset not found');
    if (asset.usages.length)
      throw new ConflictException('Unlink widgets before deleting this code');
    try {
      await this.prisma.projectCodeAsset.deleteMany({
        where: { id, projectId },
      });
    } catch (error) {
      this.rethrow(error);
    }
    return { id };
  }

  private rethrow(error: unknown): never {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2003'
    )
      throw new ConflictException('Unlink widgets before deleting this code');
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    )
      throw new ConflictException('Code name already exists in this project');
    throw error;
  }
}
