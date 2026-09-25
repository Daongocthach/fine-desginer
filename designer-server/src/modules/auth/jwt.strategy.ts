import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../../database/prisma.service';

interface JwtPayload {
  sub: string;
  username: string;
  role: string;
  sid: string;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
      issuer: 'fine-designer-server',
      audience: 'fine-designer-api',
    });
  }

  async validate(payload: JwtPayload) {
    const session = await this.prisma.authSession.findFirst({
      where: {
        id: payload.sid,
        userId: payload.sub,
        revokedAt: null,
        expiresAt: { gt: new Date() },
        user: { status: 'ACTIVE' },
      },
      select: {
        id: true,
        user: {
          select: {
            id: true,
            username: true,
            role: true,
            accessRole: {
              select: {
                rolePermissions: {
                  select: { permission: { select: { code: true } } },
                },
              },
            },
          },
        },
      },
    });
    if (!session) throw new UnauthorizedException('Session expired or revoked');

    const { accessRole, ...user } = session.user;
    return {
      ...user,
      permissions: accessRole.rolePermissions.map(
        (item) => item.permission.code,
      ),
      sessionId: session.id,
    };
  }
}
