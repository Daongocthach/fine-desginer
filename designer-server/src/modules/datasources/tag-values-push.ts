/** Push messages, clients and subscriptions of the tag values hub (TagValuesHub), and their keys. */
import { CachedTag } from './tag-metadata-cache.service';
import { TagValueMode, TagValueConsumer } from './dto/read-tag-values.dto';
import { TagValueReading } from './tag-values.service';
import { StoredTagValue } from './tag-value-store.service';
import { tagValueKey } from './tag-value-key';

export type DatasourceError = { datasourceId: string; message: string };
/** Messages the server pushes to a client. */

export type TagPushMessage =
  | { type: 'ready' }
  | {
      type: 'snapshot';
      id: number;
      timestamp: string;
      /** Every requested tag that has a reading; replaces earlier values. */
      values: Record<string, TagValueReading>;
      errors: DatasourceError[];
    }
  | {
      type: 'delta';
      id: number;
      timestamp: string;
      /** Only tags whose reading changed. */
      values: Record<string, TagValueReading>;
      /** Present when the datasource errors changed; replaces earlier errors. */
      errors?: DatasourceError[];
    }
  | { type: 'error'; id?: number; code: string; message: string };
/** One connected client, whatever the transport. */

export interface PushClient {
  send(message: TagPushMessage): void;
  /** Bytes queued for the client but not sent yet. */
  readonly bufferedAmount: number;
}
export interface Subscription {
  client: PushClient;
  id: number;
  projectId: string;
  mode: TagValueMode;
  consumer: TagValueConsumer;
  tagIds: string[];
  /** Live (OPC UA, Modbus TCP) datasources: value key -> tag IDs. */
  datasources: Map<string, Map<string, string[]>>;
  /** Tags whose values are computed (simulator mode). */
  simulated: CachedTag[];
  /** Addresses and datasources of the tags, to notice edits. */
  metadataKey: string;
  /** SIMULATOR tags rest at their initial value (runtime without simulation). */
  simulationFrozen?: boolean;
  /** Why live values are not read (project state), if they are not. */
  blocked?: string;
  errorsKey: string;
  /** Changes received while a snapshot is being built; null otherwise. */
  pending: Map<string, TagValueReading> | null;
  resyncing: boolean;
  /** Another snapshot is needed (gap, slow client, state change). */
  needsResync: boolean;
  /** When the last message was sent (epoch ms), for heartbeats. */
  lastSentAt: number;
  closed: boolean;
}
export function toReading(
  value: StoredTagValue,
  datasourceId: string,
): TagValueReading {
  return {
    value: value.value,
    quality: value.quality,
    timestamp: value.timestamp,
    datasourceId,
  };
}
export function errorsKey(errors: DatasourceError[]): string {
  return JSON.stringify(
    [...errors]
      .sort((a, b) => a.datasourceId.localeCompare(b.datasourceId))
      .map((error) => [error.datasourceId, error.message]),
  );
}
export function metadataKey(tags: CachedTag[]): string {
  return tags
    .map(
      (tag) =>
        `${tag.id}|${tag.datasourceId}|${tagValueKey(tag)}|${tag.datasource.type}`,
    )
    .join('\n');
}
