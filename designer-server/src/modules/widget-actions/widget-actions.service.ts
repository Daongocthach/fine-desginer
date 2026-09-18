import { Injectable } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { PrismaService } from '../../database/prisma.service';
import { CreateWidgetActionDto } from './dto/create-widget-action.dto';
import { UpdateWidgetActionDto } from './dto/update-widget-action.dto';
@Injectable()
export class WidgetActionsService {
  constructor(private readonly prisma: PrismaService) {}
  findAll(user: AuthUser) {
    return this.prisma.widgetAction.findMany({
      where:
        user.role === Role.ADMIN
          ? {}
          : {
              widget: {
                screen: { project: { members: { some: { userId: user.id } } } },
              },
            },
    });
  }
  create(dto: CreateWidgetActionDto) {
    return this.prisma.widgetAction.create({
      data: { ...dto, config: dto.config as Prisma.InputJsonValue },
    });
  }
  findOne(id: string) {
    return this.prisma.widgetAction.findUniqueOrThrow({ where: { id } });
  }
  update(id: string, dto: UpdateWidgetActionDto) {
    return this.prisma.widgetAction.update({
      where: { id },
      data: { ...dto, config: dto.config as Prisma.InputJsonValue },
    });
  }
  remove(id: string) {
    return this.prisma.widgetAction.delete({ where: { id } });
  }
}
