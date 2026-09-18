import { Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { PrismaService } from '../../database/prisma.service';
import { CreateScreenDto } from './dto/create-screen.dto';
import { UpdateScreenDto } from './dto/update-screen.dto';
@Injectable()
export class ScreensService {
  constructor(private readonly prisma: PrismaService) {}
  findAll(user: AuthUser) {
    return this.prisma.screen.findMany({
      where:
        user.role === Role.ADMIN
          ? {}
          : { project: { members: { some: { userId: user.id } } } },
    });
  }
  create(dto: CreateScreenDto) {
    return this.prisma.screen.create({ data: dto });
  }
  findOne(id: string) {
    return this.prisma.screen.findUniqueOrThrow({
      where: { id },
      include: { widgets: true },
    });
  }
  update(id: string, dto: UpdateScreenDto) {
    return this.prisma.screen.update({ where: { id }, data: dto });
  }
  remove(id: string) {
    return this.prisma.screen.delete({ where: { id } });
  }
}
