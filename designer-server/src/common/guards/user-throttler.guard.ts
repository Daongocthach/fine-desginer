import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { AuthUser } from '../interfaces/auth-user.interface';

/**
 * Rate limits per authenticated user, falling back to client IP for public
 * routes (login/register). Apply with `@UseGuards(UserThrottlerGuard)` so it
 * runs after the global JwtAuthGuard has populated `request.user`.
 */
@Injectable()
export class UserThrottlerGuard extends ThrottlerGuard {
  protected getTracker(request: {
    user?: AuthUser;
    ip?: string;
  }): Promise<string> {
    return Promise.resolve(
      request.user?.id
        ? `user:${request.user.id}`
        : `ip:${request.ip ?? 'unknown'}`,
    );
  }
}
