import type { Prisma } from '@prisma/client';
import type { TestConnectionDto } from '../dto/test-connection.dto';
import type { StoredTagValue } from '../tag-value-store.service';
import type { ReaderState } from './reader-state';

/** The datasource row a driver tests. */
export interface DriverDatasource {
  projectId?: string;
  id: string;
  name: string;
  type: string;
  config: Prisma.JsonValue;
  _count: { tags: number };
}

/** The tag a driver writes. */
export interface DriverTag {
  address: string;
  dataType: string;
  config: unknown;
  datasource: { type: string; config: unknown };
}

/** Tag fields as given to the tags API, before the driver normalizes them. */
export interface DriverTagInput {
  address: string;
  dataType: string;
  access?: string | null;
  metadata?: Record<string, unknown> | null;
}

/** Tag columns a driver derives from its address syntax. */
export interface NormalizedTag {
  address: string;
  dataType: string;
  access: string;
  externalId: string;
  config: Record<string, unknown>;
}

/** Health of one datasource's connection, for the diagnostics view. */
export interface DriverConnectionStats {
  /** The connection to the device (or broker) is open. */
  connected: boolean;
  /** Requests waiting on the shared connection. */
  queued?: number;
  /** Failed connects in a row (reconnect backoff). */
  failures?: number;
  lastError?: string;
}

export type DriverWriteValue = string | number | boolean;

/**
 * Result of `POST .../test-connection`. Drivers may add protocol details
 * (e.g. `modbus`).
 */
export interface ConnectionTestResult {
  datasourceId: string;
  name: string;
  type: string;
  supported: boolean;
  connected: boolean;
  status: string;
  tagCount: number;
  checkedAt: string;
  message: string;
  latencyMs?: number;
}

/**
 * Keeps the watched values of one datasource current in the TagValueStore.
 * Created by the collector per datasource and config; stopped when nobody
 * watches the datasource or its settings change.
 */
export interface DatasourceReader {
  /** One collector cycle (every second) over the watched value keys. */
  cycle(keys: string[], now: number): Promise<void>;
  /**
   * Reads keys that have no stored value yet (a screen that was just
   * opened), stores and returns them. May throw; the failure is stored.
   */
  readMissing(keys: string[]): Promise<Map<string, StoredTagValue>>;
  /** Frees subscriptions/sessions of the reader. */
  stop(): Promise<void>;
}

/**
 * One communication protocol. Adding a protocol means adding a driver and
 * registering it in DatasourceDrivers; services do not branch on the type.
 */
export interface DatasourceDriver {
  /** Short id, used by ENABLED_DRIVERS (opcua, modbus, mqtt, ...). */
  readonly id: string;
  /** Datasource types (upper case) the driver handles. */
  readonly types: readonly string[];
  /** Watched values of its tags are collected into the TagValueStore. */
  readonly live: boolean;
  /**
   * Tag names are unique per connection (in addition to the per-project
   * address/externalId rule).
   */
  readonly uniqueTagNames?: boolean;
  /**
   * The settings hold secrets the API never returns, so an update merges
   * them back while the endpoint stays the same. Otherwise the given fields
   * replace the stored ones and the result is normalized as a whole.
   */
  readonly configHasSecrets: boolean;
  /** Validated settings to store; throws BadRequestException when invalid. */
  normalizeConfig(
    type: string,
    config: Record<string, unknown>,
  ): Record<string, unknown>;
  /** Identity of the device, for duplicate checks (null: none). */
  endpointKey(type: string, config: unknown): string | null;
  test(
    datasource: DriverDatasource,
    dto: TestConnectionDto,
  ): Promise<ConnectionTestResult>;
  /** Closes pooled connections of (previous) settings. */
  release(config: unknown): Promise<void>;
  /**
   * Validates a tag's address syntax and derives its columns; throws
   * BadRequestException (prefixed with "Tag n:" when `index` is given).
   * Absent: the tag is stored as given.
   */
  normalizeTag?(tag: DriverTagInput, index?: number): NormalizedTag;
  /** Key of a tag's live value in the TagValueStore; default: its address. */
  valueKey?(tag: {
    id: string;
    address: string;
    dataType: string;
    config: unknown;
  }): string;
  /**
   * Writes a tag; resolves to the status ("Good" or the device's status).
   * Absent when the protocol cannot be written.
   */
  write?(tag: DriverTag, value: DriverWriteValue): Promise<string>;
  /**
   * Writes several tags of one connection, merging what the protocol can
   * send in one request. Resolves to one status per tag, in order; absent:
   * tags are written one by one.
   */
  writeMany?(
    writes: { tag: DriverTag; value: DriverWriteValue }[],
  ): Promise<string[]>;
  /** Health of the pooled connection of the settings (undefined: none open). */
  stats?(type: string, config: unknown): DriverConnectionStats | undefined;
  /**
   * Absent (or returning undefined) when values are not collected, e.g. the
   * simulator or a protocol whose client is not available.
   */
  createReader?(state: ReaderState): DatasourceReader | undefined;
}
