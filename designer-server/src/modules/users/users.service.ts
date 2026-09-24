import {
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../database/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { AuthUser } from '../../common/interfaces/auth-user.interface';

const select = {
  id: true,
  email: true,
  displayName: true,
  role: true,
  status: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.user.findMany({
      select,
      orderBy: { createdAt: 'desc' },
    });
  }
  findOne(id: string) {
    return this.prisma.user.findUniqueOrThrow({ where: { id }, select });
  }
  async create(dto: CreateUserDto) {
    const email = dto.email.trim().toLowerCase();
    if (await this.prisma.user.findUnique({ where: { email } })) {
      throw new ConflictException('Email is already registered');
    }
    return this.prisma.user.create({
      data: {
        email,
        username: `${email.slice(0, 80)}-${randomUUID().slice(0, 8)}`,
        displayName: dto.displayName.trim(),
        role: dto.role,
        status: dto.status,
        passwordHash: await bcrypt.hash(dto.password, 12),
      },
      select,
    });
  }
  async update(id: string, dto: UpdateUserDto) {
    const current = await this.prisma.user.findUniqueOrThrow({ where: { id } });
    const email = dto.email?.trim().toLowerCase();
    if (email) {
      const existing = await this.prisma.user.findFirst({
        where: { email, id: { not: id } },
        select: { id: true },
      });
      if (existing) throw new ConflictException('Email is already registered');
    }
    if (
      current.role === Role.ADMIN &&
      ((dto.role && dto.role !== Role.ADMIN) || dto.status === 'INACTIVE')
    ) {
      await this.ensureAnotherActiveAdmin(id);
    }
    const data: Prisma.UserUpdateInput = {
      email,
      displayName: dto.displayName?.trim(),
      role: dto.role,
      status: dto.status,
    };
    if (!dto.password) {
      return this.prisma.user.update({ where: { id }, data, select });
    }

    data.passwordHash = await bcrypt.hash(dto.password, 12);
    const now = new Date();
    const [updated] = await this.prisma.$transaction([
      this.prisma.user.update({ where: { id }, data, select }),
      this.prisma.authSession.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: now },
      }),
      this.prisma.refreshToken.updateMany({
        where: { session: { userId: id }, revokedAt: null },
        data: { revokedAt: now },
      }),
    ]);
    return updated;
  }
  async remove(id: string, user: AuthUser) {
    if (id === user.id) {
      throw new ForbiddenException('You cannot delete your own account');
    }
    const current = await this.prisma.user.findUniqueOrThrow({ where: { id } });
    if (current.role === Role.ADMIN && current.status === 'ACTIVE') {
      await this.ensureAnotherActiveAdmin(id);
    }
    return this.prisma.user.delete({ where: { id }, select });
  }

  private async ensureAnotherActiveAdmin(excludedId: string) {
    const count = await this.prisma.user.count({
      where: { id: { not: excludedId }, role: Role.ADMIN, status: 'ACTIVE' },
    });
    if (count === 0) {
      throw new ConflictException(
        'At least one active administrator is required',
      );
    }
  }
}
