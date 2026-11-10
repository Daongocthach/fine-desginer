import { ConflictException } from '@nestjs/common';
import { connectionNameKey } from '../connection-name';

/**
 * HTTP API names are unique per project because scripts call them by name.
 * `connections` are the other connections of the project (the service passes
 * them already loaded, without the datasource being updated).
 */
export function assertHttpApiNameFree(
  connections: Array<{ name: string; type: string }>,
  type: string,
  name: string,
): void {
  if (type !== 'HTTP_API') return;
  const key = connectionNameKey(name);
  if (
    connections.some(
      (connection) =>
        connection.type === 'HTTP_API' &&
        connectionNameKey(connection.name) === key,
    )
  )
    throw new ConflictException(`HTTP API "${name}" already exists`);
}
