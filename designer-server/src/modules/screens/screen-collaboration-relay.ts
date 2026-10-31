/** Messages relayed to the other peers of a screen room (ScreenCollaborationGateway): cursors, selections, locales and changes. */

import {
  Room,
  CollaborationServerMessage,
  CollaborationConnection,
  finiteOrNull,
  MAX_SELECTION_IDS,
  badRequest,
  parseLocale,
  parseChanges,
} from './screen-collaboration-protocol';

export function broadcast(
  room: Room,
  message: CollaborationServerMessage,
  except?: CollaborationConnection,
): void {
  for (const connection of room.connections)
    if (connection !== except) connection.send(message);
}

export function relayCursor(
  connection: CollaborationConnection,
  message: Record<string, unknown>,
) {
  const { room, peer } = connection;
  if (!room || !peer) return;
  const x = finiteOrNull(message.x);
  const y = finiteOrNull(message.y);
  broadcast(
    room,
    {
      type: 'cursor',
      peerId: peer.peerId,
      x: x === null || y === null ? null : x,
      y: x === null || y === null ? null : y,
    },
    connection,
  );
}

export function relaySelection(
  connection: CollaborationConnection,
  message: Record<string, unknown>,
) {
  const { room, peer } = connection;
  if (!room || !peer) return;
  const ids = message.ids;
  if (
    !Array.isArray(ids) ||
    ids.length > MAX_SELECTION_IDS ||
    !ids.every((id) => typeof id === 'string' && id.length <= 64)
  ) {
    connection.send(badRequest('ids must be a list of widget ids'));
    return;
  }
  broadcast(
    room,
    { type: 'selection', peerId: peer.peerId, ids: ids as string[] },
    connection,
  );
}

export function relayLocale(
  connection: CollaborationConnection,
  message: Record<string, unknown>,
) {
  const { room, peer } = connection;
  if (!room || !peer) return;
  const locale = parseLocale(message.locale);
  if (locale === undefined) {
    connection.send(badRequest('Invalid locale'));
    return;
  }
  if (locale === peer.locale) return;
  connection.peer = { ...peer, locale };
  broadcast(room, { type: 'peer-updated', peer: connection.peer });
}

export function relayChanges(
  connection: CollaborationConnection,
  message: Record<string, unknown>,
) {
  const { room, peer } = connection;
  if (!room || !peer) {
    connection.send(badRequest('Join a screen first'));
    return;
  }
  const clientSeq = message.clientSeq;
  if (!Number.isSafeInteger(clientSeq)) {
    connection.send(badRequest('clientSeq must be an integer'));
    return;
  }
  if (!peer.canEdit) {
    connection.send({
      type: 'error',
      code: 'FORBIDDEN',
      message: 'Insufficient project permission',
    });
    // Acknowledge anyway so the client stops holding its local values.
    connection.send({ type: 'ack', clientSeq: clientSeq as number });
    return;
  }
  const changes = parseChanges(message);
  if (!changes) {
    connection.send(badRequest('Invalid changes'));
    connection.send({ type: 'ack', clientSeq: clientSeq as number });
    return;
  }
  broadcast(
    room,
    { type: 'changes', peerId: peer.peerId, ...changes },
    connection,
  );
  connection.send({ type: 'ack', clientSeq: clientSeq as number });
}
