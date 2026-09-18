import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { PrismaService } from '../../database/prisma.service';
import { CreateWidgetBindingDto } from './dto/create-widget-binding.dto';
import { UpdateWidgetBindingDto } from './dto/update-widget-binding.dto';
@Injectable()
export class WidgetBindingsService {
  constructor(private readonly prisma: PrismaService) {}
  findAll(user: AuthUser) {
    return this.prisma.widgetBinding.findMany({
      where:
        user.role === Role.ADMIN
          ? {}
          : {
              widget: {
                screen: { project: { members: { some: { userId: user.id } } } },
              },
            },
      include: { tag: true },
    });
  }
  async create(dto: CreateWidgetBindingDto) {
    await this.validateTag(dto.widgetId, dto.tagId);
    const { transform, ...data } = dto;
    return this.prisma.widgetBinding.create({
      data: { ...data, config: (transform ?? {}) as Prisma.InputJsonValue },
    });
  }
  findOne(id: string) {
    return this.prisma.widgetBinding.findUniqueOrThrow({
      where: { id },
      include: { tag: true },
    });
  }
  async update(id: string, dto: UpdateWidgetBindingDto) {
    const current = await this.prisma.widgetBinding.findUniqueOrThrow({
      where: { id },
    });
    if (dto.tagId) await this.validateTag(current.widgetId, dto.tagId);
    const { transform, ...data } = dto;
    return this.prisma.widgetBinding.update({
      where: { id },
      data: { ...data, config: transform as Prisma.InputJsonValue },
    });
  }
  remove(id: string) {
    return this.prisma.widgetBinding.delete({ where: { id } });
  }
  private async validateTag(widgetId: string, tagId: string) {
    const [widget, tag] = await Promise.all([
      this.prisma.widget.findUnique({
        where: { id: widgetId },
        select: { screen: { select: { projectId: true } } },
      }),
      this.prisma.tag.findUnique({
        where: { id: tagId },
        select: {
          datasource: { select: { gateway: { select: { projectId: true } } } },
        },
      }),
    ]);
    if (
      !widget ||
      !tag ||
      widget.screen.projectId !== tag.datasource.gateway.projectId
    )
      throw new BadRequestException(
        'Widget and tag must belong to the same project',
      );
  }
}
