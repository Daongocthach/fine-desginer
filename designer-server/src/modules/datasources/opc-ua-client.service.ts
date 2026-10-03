import { createHash } from 'node:crypto';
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
  NodeClass,
  OPCUAClient,
  SecurityPolicy,
  UserIdentityInfo,
  UserTokenType,
  resolveNodeId,
  type DataValue,
  type ReferenceDescription,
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

interface CachedChildren {
  references: ReferenceDescription[];
  truncated: boolean;
  loadedAt: number;
}

/** Nodes per browse page by default, and at most. */
export const BROWSE_PAGE_DEFAULT = 200;
export const BROWSE_PAGE_MAX = 1_000;
/** A browsed child list is reused for later pages this long. */
const BROWSE_CACHE_TTL_MS = 60_000;
/** Child lists kept at once (least recently used dropped first). */
const BROWSE_CACHE_MAX_FOLDERS = 50;
/** Children listed per parent node, at most. */
const BROWSE_MAX_CHILDREN = 200_000;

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
  /** Child lists of browsed nodes, per connection and parent (see browsePage). */
  private readonly browseCache = new Map<
    string,
    { children: Promise<CachedChildren>; loadedAt: number; expiresAt: number }
  >();
  private readonly idleTimer = setInterval(
    () => this.closeIdleSessions(),
    60_000,
  );

  constructor(private readonly config: ConfigService) {
    this.idleTimer.unref();
  }

  parseConfig(raw: unknown): OpcUaConnectionConfig {
    const config = this.objectValue(raw);
    const endpoint = this.stringValue(config.endpoint ?? config.endpointUrl);
    if (!endpoint) {
      throw new BadRequestException(
        'OPC UA datasource config.endpoint must be an opc.tcp:// URL',
      );
    }
    this.assertEndpointAllowed(endpoint);

    const securityMode = this.securityMode(
      this.stringValue(config.securityMode ?? config.security_mode) ?? 'None',
    );
    const securityPolicy = this.securityPolicy(
      this.stringValue(config.securityPolicy ?? config.security_policy) ??
        'None',
    );
    const configuredTimeout = Number(
      config.connectionTimeoutMs ?? config.connection_timeout_ms ?? 5000,
    );
    const connectionTimeoutMs = Number.isFinite(configuredTimeout)
      ? Math.min(Math.max(configuredTimeout, 1000), 60_000)
      : 5000;

    return {
      endpoint,
      securityMode,
      securityPolicy,
      connectionTimeoutMs,
      userIdentity: this.userIdentity(config),
    };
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
    const key = this.poolKey(config);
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

  async browse(
    config: OpcUaConnectionConfig,
    parentNodeId = 'ns=0;i=85',
    recursive = false,
  ): Promise<OpcUaBrowseResult> {
    try {
      resolveNodeId(parentNodeId);
    } catch {
      throw new BadRequestException(`Invalid OPC UA NodeId: ${parentNodeId}`);
    }

    const maxNodes = 500;
    const maxDepth = 20;
    return this.withSession(config, async (session) => {
      const collected: Array<{
        reference: ReferenceDescription;
        path: string[];
      }> = [];
      const seenNodes = new Set<string>();
      const seenParents = new Set<string>([parentNodeId]);
      const queue: Array<{ nodeId: string; path: string[]; depth: number }> = [
        { nodeId: parentNodeId, path: [], depth: 0 },
      ];
      let truncated = false;

      while (queue.length > 0 && collected.length < maxNodes) {
        const current = queue.shift()!;
        let result = await session.browse(current.nodeId);

        while (true) {
          for (const reference of result.references ?? []) {
            const nodeId = reference.nodeId.toString();
            if (seenNodes.has(nodeId)) continue;
            if (collected.length >= maxNodes) {
              truncated = true;
              break;
            }

            seenNodes.add(nodeId);
            const label =
              reference.displayName.text ?? reference.browseName.name ?? nodeId;
            const path = [...current.path, label];
            collected.push({ reference, path });

            const browseable =
              reference.nodeClass === NodeClass.Object ||
              reference.nodeClass === NodeClass.View;
            if (recursive && browseable && !seenParents.has(nodeId)) {
              if (current.depth + 1 < maxDepth) {
                seenParents.add(nodeId);
                queue.push({ nodeId, path, depth: current.depth + 1 });
              } else {
                truncated = true;
              }
            }
          }

          if (!result.continuationPoint?.length) break;
          if (collected.length >= maxNodes) {
            await session.browseNext(result.continuationPoint, true);
            truncated = true;
            break;
          }
          result = await session.browseNext(result.continuationPoint, false);
        }

        if (!recursive) break;
      }

      if (queue.length > 0) truncated = true;

      return { truncated, nodes: await this.describeNodes(session, collected) };
    });
  }

  /**
   * One page of the direct children of `parentNodeId`. The whole child list is
   * browsed once (following continuation points to the end) and cached for
   * BROWSE_CACHE_TTL_MS, so later pages are a slice; continuation points are
   * never kept across requests (they are per session, few and short-lived).
   * Data type and access level are read only for the nodes of the page.
   * `fresherThan` (epoch ms) re-browses when the cached list is older.
   */
  async browsePage(
    config: OpcUaConnectionConfig,
    parentNodeId: string,
    { offset = 0, limit = BROWSE_PAGE_DEFAULT, fresherThan = 0 } = {},
  ): Promise<OpcUaBrowsePage> {
    try {
      resolveNodeId(parentNodeId);
    } catch {
      throw new BadRequestException(`Invalid OPC UA NodeId: ${parentNodeId}`);
    }
    const pageSize = Math.min(BROWSE_PAGE_MAX, Math.max(1, limit));
    return this.withSession(config, async (session) => {
      const children = await this.cachedChildren(
        session,
        `${this.poolKey(config)}|${parentNodeId}`,
        parentNodeId,
        fresherThan,
      );
      const start = Math.min(Math.max(0, offset), children.references.length);
      const end = Math.min(start + pageSize, children.references.length);
      const page = children.references.slice(start, end).map((reference) => ({
        reference,
        path: [this.referenceLabel(reference)],
      }));
      return {
        nodes: await this.describeNodes(session, page),
        offset: start,
        total: children.references.length,
        nextOffset: end < children.references.length ? end : null,
        truncated: children.truncated,
        loadedAt: children.loadedAt,
      };
    });
  }

  /** Every direct child reference of a node, from the cache when recent enough. */
  private cachedChildren(
    session: ClientSession,
    key: string,
    parentNodeId: string,
    fresherThan: number,
  ): Promise<CachedChildren> {
    const now = Date.now();
    for (const [cachedKey, entry] of this.browseCache)
      if (entry.expiresAt <= now) this.browseCache.delete(cachedKey);
    const cached = this.browseCache.get(key);
    if (cached && cached.loadedAt >= fresherThan) {
      // Refresh recency so the LRU bound drops the folders nobody looks at.
      this.browseCache.delete(key);
      this.browseCache.set(key, cached);
      return cached.children;
    }

    const loadedAt = Date.now();
    const children = this.browseAllChildren(session, parentNodeId).then(
      (references) => ({ ...references, loadedAt }),
    );
    this.browseCache.set(key, {
      children,
      loadedAt,
      expiresAt: loadedAt + BROWSE_CACHE_TTL_MS,
    });
    while (this.browseCache.size > BROWSE_CACHE_MAX_FOLDERS)
      this.browseCache.delete(this.browseCache.keys().next().value!);
    // A failed browse is not cached.
    children.catch(() => {
      if (this.browseCache.get(key)?.children === children)
        this.browseCache.delete(key);
    });
    return children;
  }

  private async browseAllChildren(
    session: ClientSession,
    parentNodeId: string,
  ): Promise<{ references: ReferenceDescription[]; truncated: boolean }> {
    const references: ReferenceDescription[] = [];
    const seen = new Set<string>();
    let result = await session.browse(parentNodeId);
    while (true) {
      for (const reference of result.references ?? []) {
        const nodeId = reference.nodeId.toString();
        if (seen.has(nodeId)) continue;
        seen.add(nodeId);
        references.push(reference);
      }
      if (!result.continuationPoint?.length)
        return { references, truncated: false };
      if (references.length >= BROWSE_MAX_CHILDREN) {
        await session.browseNext(result.continuationPoint, true);
        return { references, truncated: true };
      }
      result = await session.browseNext(result.continuationPoint, false);
    }
  }

  private referenceLabel(reference: ReferenceDescription): string {
    return (
      reference.displayName.text ??
      reference.browseName.name ??
      reference.nodeId.toString()
    );
  }

  /** Browse nodes with data type and access level of their variables. */
  private async describeNodes(
    session: ClientSession,
    collected: Array<{ reference: ReferenceDescription; path: string[] }>,
  ): Promise<OpcUaBrowseNode[]> {
    const variableIndexes = collected
      .map(({ reference }, index) =>
        reference.nodeClass === NodeClass.Variable ? index : -1,
      )
      .filter((index) => index >= 0);
    const toRead = variableIndexes.flatMap((index) => [
      {
        nodeId: collected[index].reference.nodeId,
        attributeId: AttributeIds.DataType,
      },
      {
        nodeId: collected[index].reference.nodeId,
        attributeId: AttributeIds.UserAccessLevel,
      },
      {
        nodeId: collected[index].reference.nodeId,
        attributeId: AttributeIds.AccessLevel,
      },
    ]);
    // In chunks the server accepts (a 1000-node page needs 3000 attributes).
    const attributes: DataValue[] = [];
    if (toRead.length) {
      const chunkSize = await this.nodesPerRead(session);
      for (let start = 0; start < toRead.length; start += chunkSize)
        attributes.push(
          ...(await session.read(toRead.slice(start, start + chunkSize))),
        );
    }
    const variableAttributes = new Map<
      number,
      { dataTypeNodeId: string | null; accessLevel: number | null }
    >();
    variableIndexes.forEach((nodeIndex, attributeIndex) => {
      const dataType = attributes[attributeIndex * 3];
      const userAccess = attributes[attributeIndex * 3 + 1];
      const access = attributes[attributeIndex * 3 + 2];
      const userAccessLevel =
        userAccess?.statusCode.isGood() &&
        typeof userAccess.value?.value === 'number'
          ? userAccess.value.value
          : null;
      const accessLevel =
        access?.statusCode.isGood() && typeof access.value?.value === 'number'
          ? access.value.value
          : null;
      variableAttributes.set(nodeIndex, {
        dataTypeNodeId: dataType?.statusCode.isGood()
          ? String(dataType.value?.value)
          : null,
        accessLevel: userAccessLevel ?? accessLevel,
      });
    });

    return collected.map(({ reference, path }, index) => {
      const variable = variableAttributes.get(index);
      const accessLevel = variable?.accessLevel ?? null;
      return {
        nodeId: reference.nodeId.toString(),
        browseName: reference.browseName.toString(),
        displayName:
          reference.displayName.text ?? reference.browseName.name ?? '',
        nodeClass:
          NodeClass[reference.nodeClass] ?? String(reference.nodeClass),
        dataType: this.dataTypeName(variable?.dataTypeNodeId),
        dataTypeNodeId: variable?.dataTypeNodeId ?? null,
        accessLevel,
        readable: accessLevel !== null && (accessLevel & 1) === 1,
        writable: accessLevel !== null && (accessLevel & 2) === 2,
        hasChildren:
          reference.nodeClass === NodeClass.Object ||
          reference.nodeClass === NodeClass.View,
        path,
      };
    });
  }

  private dataTypeName(nodeId?: string | null): string | null {
    if (!nodeId) return null;
    const match = /^ns=0;i=(\d+)$/.exec(nodeId);
    if (!match) return 'CUSTOM';
    const standardTypes: Record<number, string> = {
      1: 'BOOLEAN',
      2: 'SBYTE',
      3: 'BYTE',
      4: 'INT16',
      5: 'UINT16',
      6: 'INT32',
      7: 'UINT32',
      8: 'INT64',
      9: 'UINT64',
      10: 'FLOAT',
      11: 'DOUBLE',
      12: 'STRING',
      13: 'DATETIME',
      14: 'GUID',
      15: 'BYTESTRING',
      17: 'NODEID',
      19: 'STATUSCODE',
      20: 'QUALIFIEDNAME',
      21: 'LOCALIZEDTEXT',
      22: 'EXTENSIONOBJECT',
      23: 'DATAVALUE',
      24: 'VARIANT',
    };
    return standardTypes[Number(match[1])] ?? nodeId;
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
    await this.dispose(this.poolKey(config));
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
    const key = this.poolKey(config);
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

  /** Hash of the connection identity; credentials are never kept as map keys. */
  private poolKey(config: OpcUaConnectionConfig): string {
    return createHash('sha256')
      .update(
        JSON.stringify([
          config.endpoint,
          config.securityMode,
          config.securityPolicy,
          config.userIdentity,
        ]),
      )
      .digest('hex');
  }

  private assertEndpointAllowed(endpoint: string): void {
    let parsed: URL;
    try {
      parsed = new URL(endpoint);
    } catch {
      throw new BadRequestException(
        'OPC UA datasource config.endpoint must be a valid URL',
      );
    }
    if (parsed.protocol !== 'opc.tcp:' || !parsed.hostname) {
      throw new BadRequestException(
        'OPC UA datasource config.endpoint must be an opc.tcp:// URL',
      );
    }
    if (parsed.username || parsed.password) {
      throw new BadRequestException(
        'OPC UA credentials must not be embedded in the endpoint URL',
      );
    }

    const hostname = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
    const allowedHosts = this.allowedHosts();
    if (!allowedHosts.includes('*') && !allowedHosts.includes(hostname)) {
      throw new BadRequestException('OPC UA endpoint host is not allowed');
    }
  }

  private allowedHosts(): string[] {
    return this.config
      .get<string>('OPC_UA_ALLOWED_HOSTS', 'localhost,127.0.0.1,::1')
      .split(',')
      .map((host) =>
        host
          .trim()
          .replace(/^\[|\]$/g, '')
          .toLowerCase(),
      )
      .filter(Boolean);
  }

  private userIdentity(config: Record<string, unknown>): UserIdentityInfo {
    const authentication = this.objectValue(config.authentication);
    const type = (
      this.stringValue(authentication.type ?? config.authenticationType) ??
      'anonymous'
    ).toLowerCase();

    if (type === 'anonymous') return { type: UserTokenType.Anonymous };
    if (type !== 'username') {
      throw new BadRequestException(
        'OPC UA authentication.type must be anonymous or username',
      );
    }

    const userName = this.stringValue(
      authentication.username ?? authentication.userName ?? config.username,
    );
    const password = this.stringValue(
      authentication.password ?? config.password,
    );
    if (!userName || password === undefined) {
      throw new BadRequestException(
        'OPC UA username authentication requires username and password',
      );
    }
    return { type: UserTokenType.UserName, userName, password };
  }

  private securityMode(value: string): MessageSecurityMode {
    const key = value.replace(/[_\s-]/g, '').toLowerCase();
    if (key === 'none') return MessageSecurityMode.None;
    if (key === 'sign') return MessageSecurityMode.Sign;
    if (key === 'signandencrypt') return MessageSecurityMode.SignAndEncrypt;
    throw new BadRequestException(`Unsupported OPC UA security mode: ${value}`);
  }

  private securityPolicy(value: string): SecurityPolicy {
    const policy = Object.values(SecurityPolicy).find(
      (candidate) =>
        candidate.toLowerCase() === value.toLowerCase() ||
        candidate.split('#').pop()?.toLowerCase() === value.toLowerCase(),
    );
    if (!policy) {
      throw new BadRequestException(
        `Unsupported OPC UA security policy: ${value}`,
      );
    }
    return policy;
  }

  private objectValue(value: unknown): Record<string, unknown> {
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  }

  private stringValue(value: unknown): string | undefined {
    return typeof value === 'string' ? value.trim() : undefined;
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
