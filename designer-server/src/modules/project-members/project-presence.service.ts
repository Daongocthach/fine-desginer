import { Injectable, MessageEvent } from '@nestjs/common';
import { Observable } from 'rxjs';
import { PrismaService } from '../../database/prisma.service';

export interface ProjectPresenceUser {
  presenceId: string;
  id: string;
  username: string;
  displayName: string | null;
  role?: string;
}

interface PresenceConnection {
  id: symbol;
  user: ProjectPresenceUser;
  emit: (event: MessageEvent) => void;
}

@Injectable()
export class ProjectPresenceService {
  private readonly projects = new Map<
    string,
    Map<symbol, PresenceConnection>
  >();

  constructor(private readonly prisma: PrismaService) {}

  async connect(projectId: string, userId: string, presenceId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { id: true, username: true, displayName: true, role: true },
    });

    return new Observable<MessageEvent>((subscriber) => {
      const connection: PresenceConnection = {
        id: Symbol('presence-connection'),
        user: { ...user, presenceId },
        emit: (event) => subscriber.next(event),
      };
      const connections = this.projects.get(projectId) ?? new Map();
      connections.set(connection.id, connection);
      this.projects.set(projectId, connections);
      this.broadcast(projectId);

      const heartbeat = setInterval(
        () =>
          subscriber.next({
            type: 'heartbeat',
            data: { timestamp: Date.now() },
          }),
        25_000,
      );

      return () => {
        clearInterval(heartbeat);
        const current = this.projects.get(projectId);
        current?.delete(connection.id);
        if (!current?.size) this.projects.delete(projectId);
        else this.broadcast(projectId);
      };
    });
  }

  private broadcast(projectId: string) {
    const connections = this.projects.get(projectId);
    if (!connections) return;

    const users = Array.from(
      new Map(
        Array.from(connections.values()).map(({ user }) => [
          user.presenceId,
          user,
        ]),
      ).values(),
    );
    const event: MessageEvent = { type: 'presence', data: { users } };
    connections.forEach(({ emit }) => emit(event));
  }
}
