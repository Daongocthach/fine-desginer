import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AttributeIds,
  ClientSession,
  DataType,
  MessageSecurityMode,
  OPCUAClient,
  SecurityPolicy,
  UserIdentityInfo,
  resolveNodeId,
} from 'node-opcua';
import {
  OpcUaSubscription,
  type OpcUaSubscriptionHandlers,
  toReading,
} from './opc-ua-subscription';
import {
  OPC_UA_MAX_ITEMS_PER_CALL,
  OPC_UA_MAX_NOTIFICATIONS_PER_PUBLISH,
  OPC_UA_PUBLISHING_INTERVAL_MS,
  OPC_UA_READ_CONCURRENCY,
} from './tag-values.constants';
import { OpcUaBrowser } from './opc-ua-browser';
import {
  parseOpcUaConnectionConfig,
  poolKey,
} from './opc-ua-connection-config';
export { BROWSE_PAGE_DEFAULT, BROWSE_PAGE_MAX } from './opc-ua-browser';

export interface OpcUaConnectionConfig {
  endpoint: string;
  securityMode: MessageSecurityMode;
  securityPolicy: SecurityPolicy;
  connectionTimeoutMs: number;
  userIdentity: UserIdentityInfo;
}

export interface OpcUaReadResult {
  nodeId: string;
  value: unknown;
  quality: string;
  timestamp: string;
}

export interface OpcUaBrowseNode {
  nodeId: string;
  browseName: string;
  displayName: string;
  nodeClass: string;
  dataType: string | null;
  dataTypeNodeId: string | null;
  accessLevel: number | null;
  readable: boolean;
  writable: boolean;
  hasChildren: boolean;
  path: string[];
}

export interface OpcUaBrowseResult {
  nodes: OpcUaBrowseNode[];
  truncated: boolean;
}

/** One page of a node's direct children. */
export interface OpcUaBrowsePage {
  nodes: OpcUaBrowseNode[];
  offset: number;
  /** Direct children of the parent (all pages). */
  total: number;
  /** Offset of the next page, or null on the last page. */
  nextOffset: number | null;
  /** The parent has more than BROWSE_MAX_CHILDREN children; the rest is not listed. */
  truncated: boolean;
  /** When the child list was browsed from the server (epoch ms). */
  loadedAt: number;
}

interface PooledSession {
  client: OPCUAClient;
  session: ClientSession;
  lastUsedAt: number;
  /** Open subscriptions keep the session from being closed as idle. */
  subscriptions: Set<OpcUaSubscription>;
}

/** Nodes per Read request when the server does not report its limit. */
const DEFAULT_NODES_PER_READ = 500;
/** Upper bound per Read request, even when the server allows more. */
const MAX_NODES_PER_READ = 1000;
/** Server_ServerCapabilities_OperationLimits_MaxNodesPerRead */
const MAX_NODES_PER_READ_NODE_ID = 'ns=0;i=11705';
/** Server_ServerCapabilities_OperationLimits_MaxMonitoredItemsPerCall */
const MAX_MONITORED_ITEMS_PER_CALL_NODE_ID = 'ns=0;i=11714';
const DEFAULT_ITEMS_PER_CALL = 500;

@Injectable()
export class OpcUaClientService implements OnModuleDestroy {
  /** Sessions stay open while in use; unused ones close after this idle time. */
  private readonly idleTimeoutMs = 10 * 60_000;
  private readonly pool = new Map<string, Promise<PooledSession>>();
  private readonly readLimits = new WeakMap<ClientSession, Promise<number>>();
  private readonly idleTimer = setInterval(
    () => this.closeIdleSessions(),
    60_000,
  );
  private readonly browser = new OpcUaBrowser(
    (config, operation) => this.withSession(config, operation),
    (session) => this.nodesPerRead(session),
  );

  constructor(private readonly config: ConfigService) {
    this.idleTimer.unref();
  }

  parseConfig(raw: unknown): OpcUaConnectionConfig {
    return parseOpcUaConnectionConfig(this.config, raw);
  }

  async testConnection(config: OpcUaConnectionConfig): Promise<void> {
    await this.withSession(config, async () => undefined);
  }

  /**
   * Reads the Value attribute of many nodes, in chunks the server accepts.
   * Results keep the order of `nodeIds`. A malformed NodeId is answered
   * locally with BadNodeIdInvalid instead of failing the whole read.
   */
  async read(
    config: OpcUaConnectionConfig,
    nodeIds: string[],
  ): Promise<OpcUaReadResult[]> {
    if (nodeIds.length === 0) return [];

    const results = new Array<OpcUaReadResult>(nodeIds.length);
    const valid: number[] = [];
    nodeIds.forEach((nodeId, index) => {
      try {
        resolveNodeId(nodeId);
        valid.push(index);
      } catch {
        results[index] = {
          nodeId,
          value: null,
          quality: 'BadNodeIdInvalid',
          timestamp: new Date().toISOString(),
        };
      }
    });
    if (valid.length === 0) return results;

    return this.withSession(config, async (session) => {
      const chunkSize = await this.nodesPerRead(session);
      const chunks: number[][] = [];
      for (let start = 0; start < valid.length; start += chunkSize)
        chunks.push(valid.slice(start, start + chunkSize));

      // A few chunks run at once, so thousands of nodes do not need one
      // sequential round trip per chunk, without flooding the server.
      const failures: unknown[] = [];
      let next = 0;
      const worker = async () => {
        while (next < chunks.length) {
          const chunk = chunks[next++];
          try {
            await this.readChunk(session, nodeIds, chunk, results);
          } catch (error) {
            failures.push(error);
            const timestamp = new Date().toISOString();
            for (const index of chunk) {
              results[index] = {
                nodeId: nodeIds[index],
                value: null,
                quality: 'BadCommunicationError',
                timestamp,
              };
            }
          }
        }
      };
      await Promise.all(
        Array.from(
          { length: Math.min(OPC_UA_READ_CONCURRENCY, chunks.length) },
          worker,
        ),
      );
      // Only a read where every chunk failed means the session is unusable;
      // otherwise the failed nodes are reported per node.
      if (failures.length === chunks.length) throw failures[0];
      return results;
    });
  }

  /**
   * Writes one scalar value to the Value attribute of `nodeId`. The node is
   * read first so the value is sent with the variant type the server expects
   * (writing a JS number as Double to an Int16 node is rejected). Returns the
   * OPC UA status name, e.g. "Good" or "BadNotWritable".
   */
  async write(
    config: OpcUaConnectionConfig,
    nodeId: string,
    value: string | number | boolean,
  ): Promise<string> {
    try {
      resolveNodeId(nodeId);
    } catch {
      throw new BadRequestException('Tag address is not a valid OPC UA NodeId');
    }
    return this.withSession(config, async (session) => {
      const current = await session.read({
        nodeId,
        attributeId: AttributeIds.Value,
      });
      const dataType = current.value?.dataType ?? DataType.Null;
      if (dataType === DataType.Null)
        throw new BadRequestException(
          'Tag value type is unknown; read the tag once before writing',
        );
      if (current.value?.arrayType)
        throw new BadRequestException('Writing array values is not supported');
      const status = await session.write({
        nodeId,
        attributeId: AttributeIds.Value,
        value: {
          value: { dataType, value: coerceVariantValue(dataType, value) },
        },
      });
      return status.name;
    });
  }

  private async readChunk(
    session: ClientSession,
    nodeIds: string[],
    chunk: number[],
    results: OpcUaReadResult[],
  ): Promise<void> {
    const dataValues = await session.read(
      chunk.map((index) => ({
        nodeId: nodeIds[index],
        attributeId: AttributeIds.Value,
      })),
    );
    dataValues.forEach((dataValue, position) => {
      const index = chunk[position];
      results[index] = toReading(nodeIds[index], dataValue);
    });
  }

  /**
   * Opens an OPC UA subscription on the shared session of `config`. The
   * server then reports data changes of the monitored nodes (see
   * OpcUaSubscription.sync) instead of being read every interval.
   */
  async subscribe(
    config: OpcUaConnectionConfig,
    handlers: OpcUaSubscriptionHandlers,
  ): Promise<OpcUaSubscription> {
    const key = poolKey(config);
    let entry: PooledSession;
    try {
      entry = await this.acquire(key, config);
    } catch (error) {
      await this.dispose(key);
      throw new BadGatewayException(
        'OPC UA server is unavailable or rejected the request',
        { cause: error },
      );
    }
    entry.lastUsedAt = Date.now();
    try {
      const subscription = await entry.session.createSubscription2({
        requestedPublishingInterval: OPC_UA_PUBLISHING_INTERVAL_MS,
        // Lifetime 30 s, keep-alive every 2.5 s without changes.
        requestedLifetimeCount: 120,
        requestedMaxKeepAliveCount: 10,
        maxNotificationsPerPublish: OPC_UA_MAX_NOTIFICATIONS_PER_PUBLISH,
        publishingEnabled: true,
        priority: 10,
      });
      const itemsPerCall = await this.monitoredItemsPerCall(entry.session);
      const handle = new OpcUaSubscription(
        subscription,
        itemsPerCall,
        handlers,
        (ended) => entry.subscriptions.delete(ended),
      );
      entry.subscriptions.add(handle);
      return handle;
    } catch (error) {
      // The session stays usable for reads (e.g. a server without
      // subscription support or with too many subscriptions).
      throw new BadGatewayException('OPC UA server rejected the subscription', {
        cause: error,
      });
    }
  }

  /** Nodes per Read request: the server's MaxNodesPerRead, read once per session. */
  private nodesPerRead(session: ClientSession): Promise<number> {
    let limit = this.readLimits.get(session);
    if (!limit) {
      limit = this.operationLimit(
        session,
        MAX_NODES_PER_READ_NODE_ID,
        DEFAULT_NODES_PER_READ,
        MAX_NODES_PER_READ,
      );
      this.readLimits.set(session, limit);
    }
    return limit;
  }

  /** Monitored items per CreateMonitoredItems call: the server's limit, capped. */
  private monitoredItemsPerCall(session: ClientSession): Promise<number> {
    return this.operationLimit(
      session,
      MAX_MONITORED_ITEMS_PER_CALL_NODE_ID,
      DEFAULT_ITEMS_PER_CALL,
      OPC_UA_MAX_ITEMS_PER_CALL,
    );
  }

  /** An OperationLimits value; 0 means the server sets no limit. */
  private operationLimit(
    session: ClientSession,
    nodeId: string,
    fallback: number,
    max: number,
  ): Promise<number> {
    return session
      .read({ nodeId, attributeId: AttributeIds.Value })
      .then((dataValue) => {
        const reported = Number(dataValue.value?.value);
        if (
          !dataValue.statusCode.isGood() ||
          !Number.isInteger(reported) ||
          reported < 0
        )
          return fallback;
        return reported === 0 ? max : Math.min(reported, max);
      })
      .catch(() => fallback);
  }

  browse(
    config: OpcUaConnectionConfig,
    parentNodeId = 'ns=0;i=85',
    recursive = false,
  ) {
    return this.browser.browse(config, parentNodeId, recursive);
  }

  /**
   * One page of the direct children of `parentNodeId`. The whole child list is
   * browsed once (following continuation points to the end) and cached for
   * BROWSE_CACHE_TTL_MS, so later pages are a slice; continuation points are
   * never kept across requests (they are per session, few and short-lived).
   * Data type and access level are read only for the nodes of the page.
   * `fresherThan` (epoch ms) re-browses when the cached list is older.
   */
  browsePage(
    config: OpcUaConnectionConfig,
    parentNodeId: string,
    arg2?: Parameters<OpcUaBrowser['browsePage']>[2],
  ) {
    return this.browser.browsePage(config, parentNodeId, arg2);
  }

  searchNodes(
    config: OpcUaConnectionConfig,
    parentNodeId: string,
    query: string,
    arg3?: Parameters<OpcUaBrowser['searchNodes']>[3],
  ) {
    return this.browser.searchNodes(config, parentNodeId, query, arg3);
  }

  /** Closes every pooled session (e.g. on shutdown). */
  async onModuleDestroy(): Promise<void> {
    clearInterval(this.idleTimer);
    await Promise.all(
      Array.from(this.pool.keys()).map((key) => this.dispose(key)),
    );
  }

  /** Drops the pooled session of a connection whose config changed or was deleted. */
  async release(raw: unknown): Promise<void> {
    let config: OpcUaConnectionConfig;
    try {
      config = this.parseConfig(raw);
    } catch {
      return;
    }
    await this.dispose(poolKey(config));
  }

  /**
   * Runs an operation on a shared session. One session is opened per connection
   * config and reused by every project, designer and runtime request. A failed
   * operation drops the session so the next call reconnects.
   */
  private async withSession<T>(
    config: OpcUaConnectionConfig,
    operation: (session: ClientSession) => Promise<T>,
  ): Promise<T> {
    const key = poolKey(config);
    try {
      const entry = await this.acquire(key, config);
      entry.lastUsedAt = Date.now();
      return await operation(entry.session);
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      await this.dispose(key);
      throw new BadGatewayException(
        'OPC UA server is unavailable or rejected the request',
        { cause: error },
      );
    }
  }

  private acquire(
    key: string,
    config: OpcUaConnectionConfig,
  ): Promise<PooledSession> {
    const existing = this.pool.get(key);
    if (existing) return existing;

    const pending = this.open(key, config);
    this.pool.set(key, pending);
    pending.catch(() => {
      if (this.pool.get(key) === pending) this.pool.delete(key);
    });
    return pending;
  }

  private async open(
    key: string,
    config: OpcUaConnectionConfig,
  ): Promise<PooledSession> {
    const client = OPCUAClient.create({
      connectionStrategy: { initialDelay: 250, maxRetry: 1 },
      transportTimeout: config.connectionTimeoutMs,
      endpointMustExist: false,
      keepSessionAlive: true,
      securityMode: config.securityMode,
      securityPolicy: config.securityPolicy,
    });
    try {
      await client.connect(config.endpoint);
      const session = await client.createSession(config.userIdentity);
      const drop = () => void this.dispose(key);
      client.on('connection_lost', drop);
      client.on('close', drop);
      session.on('session_closed', drop);
      return {
        client,
        session,
        lastUsedAt: Date.now(),
        subscriptions: new Set(),
      };
    } catch (error) {
      await client.disconnect().catch(() => undefined);
      throw error;
    }
  }

  private async dispose(key: string): Promise<void> {
    const pending = this.pool.get(key);
    if (!pending) return;
    this.pool.delete(key);
    const entry = await pending.catch(() => undefined);
    if (!entry) return;
    const lost = new Error('OPC UA session closed');
    for (const subscription of [...entry.subscriptions]) subscription.end(lost);
    entry.client.removeAllListeners();
    entry.session.removeAllListeners();
    await entry.session.close().catch(() => undefined);
    await entry.client.disconnect().catch(() => undefined);
  }

  private closeIdleSessions(): void {
    const now = Date.now();
    for (const [key, pending] of this.pool) {
      void pending
        .then((entry) => {
          if (
            !entry.subscriptions.size &&
            now - entry.lastUsedAt > this.idleTimeoutMs
          )
            return this.dispose(key);
        })
        .catch(() => undefined);
    }
  }
}

const INTEGER_TYPES = new Set<DataType>([
  DataType.SByte,
  DataType.Byte,
  DataType.Int16,
  DataType.UInt16,
  DataType.Int32,
  DataType.UInt32,
]);

/** Converts a JSON value to the JS value node-opcua expects for `dataType`. */
export function coerceVariantValue(
  dataType: DataType,
  value: string | number | boolean,
): string | number | boolean {
  if (dataType === DataType.Boolean) {
    if (typeof value === 'boolean') return value;
    if (value === 1 || value === '1' || value === 'true') return true;
    if (value === 0 || value === '0' || value === 'false') return false;
    throw new BadRequestException('Value must be a boolean');
  }
  if (dataType === DataType.String) return String(value);
  const numeric = Number(value);
  if (!Number.isFinite(numeric))
    throw new BadRequestException('Value must be a number');
  if (INTEGER_TYPES.has(dataType)) {
    if (!Number.isInteger(numeric))
      throw new BadRequestException('Value must be an integer');
    return numeric;
  }
  if (dataType === DataType.Float || dataType === DataType.Double)
    return numeric;
  throw new BadRequestException(
    `Writing ${DataType[dataType]} values is not supported`,
  );
}
