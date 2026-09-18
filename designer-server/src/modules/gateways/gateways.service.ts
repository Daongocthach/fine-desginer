import { Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { PrismaService } from '../../database/prisma.service';
import { CreateGatewayDto } from './dto/create-gateway.dto';
import { UpdateGatewayDto } from './dto/update-gateway.dto';
@Injectable()
export class GatewaysService {
  constructor(private readonly prisma: PrismaService) {}
  findAll(user: AuthUser) {
    return this.prisma.gateway.findMany({
      where:
        user.role === Role.ADMIN
          ? {}
          : { project: { members: { some: { userId: user.id } } } },
    });
  }
  create(dto: CreateGatewayDto) {
    return this.prisma.gateway.create({ data: dto });
  }
  findOne(id: string) {
    return this.prisma.gateway.findUniqueOrThrow({ where: { id } });
  }
  update(id: string, dto: UpdateGatewayDto) {
    return this.prisma.gateway.update({ where: { id }, data: dto });
  }
  remove(id: string) {
    return this.prisma.gateway.delete({ where: { id } });
  }
}
