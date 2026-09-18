import { Injectable } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { PrismaService } from '../../database/prisma.service';
import { CreateWidgetDto } from './dto/create-widget.dto';
import { UpdateWidgetDto } from './dto/update-widget.dto';
@Injectable()
export class WidgetsService {
  constructor(private readonly prisma: PrismaService) {}
  findAll(user: AuthUser) {
    return this.prisma.widget.findMany({
      where:
        user.role === Role.ADMIN
          ? {}
          : { screen: { project: { members: { some: { userId: user.id } } } } },
    });
  }
  create(dto: CreateWidgetDto) {
    const { position, ...data } = dto;
    return this.prisma.widget.create({
      data: {
        ...data,
        ...this.position(position),
        config: (dto.config ?? {}) as Prisma.InputJsonValue,
      },
    });
  }
  findOne(id: string) {
    return this.prisma.widget.findUniqueOrThrow({
      where: { id },
      include: { bindings: true, actions: true },
    });
  }
  update(id: string, dto: UpdateWidgetDto) {
    const { position, ...data } = dto;
    return this.prisma.widget.update({
      where: { id },
      data: {
        ...data,
        ...(position ? this.position(position) : {}),
        config: dto.config as Prisma.InputJsonValue,
      },
    });
  }
  remove(id: string) {
    return this.prisma.widget.delete({ where: { id } });
  }
  private position(value: Record<string, unknown>) {
    return {
      x: Number(value.x ?? 0),
      y: Number(value.y ?? 0),
      width: Number(value.width ?? 100),
      height: Number(value.height ?? 100),
      zIndex: Number(value.zIndex ?? 0),
    };
  }
}
