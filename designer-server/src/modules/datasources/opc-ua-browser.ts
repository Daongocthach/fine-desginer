/** Browsing of OPC UA address spaces with a per-connection cache of child lists (OpcUaClientService). */
import {
  AttributeIds,
  ClientSession,
  NodeClass,
  resolveNodeId,
  type DataValue,
  type ReferenceDescription,
} from 'node-opcua';
import { BadRequestException } from '@nestjs/common';
import type {
  OpcUaBrowseNode,
  OpcUaBrowsePage,
  OpcUaBrowseResult,
  OpcUaConnectionConfig,
} from './opc-ua-client.service';
import { poolKey } from './opc-ua-connection-config';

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
const BROWSE_CACHE_MAX_FOLDERS = 500;

/** Children listed per parent node, at most. */
const BROWSE_MAX_CHILDREN = 200_000;

/** OPC UA standard Server diagnostics folder (deferred during full-tree search). */
const SERVER_DIAGNOSTICS_NODE_ID = 'ns=0;i=2253';

/** Safety bounds for recursive tree search so huge servers never hang. */
const SEARCH_MAX_DEPTH = 10;
const SEARCH_MAX_FOLDERS = 250;
const SEARCH_MAX_SCANNED = 50_000;
const SEARCH_TIME_BUDGET_MS = 5_000;

export class OpcUaBrowser {
  constructor(
    private readonly withSession: <T>(
      config: OpcUaConnectionConfig,
      operation: (session: ClientSession) => Promise<T>,
    ) => Promise<T>,
    private readonly nodesPerRead: (session: ClientSession) => Promise<number>,
  ) {}

  /** Child lists of browsed nodes, per connection and parent (see browsePage). */
  private readonly browseCache = new Map<
    string,
    { children: Promise<CachedChildren>; loadedAt: number; expiresAt: number }
  >();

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
        `${poolKey(config)}|${parentNodeId}`,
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

  /**
   * Searches descendants of `parentNodeId` (BFS) for nodes whose displayName,
   * browseName, or nodeId contains `query` (case-insensitive). Reuses
   * `browseCache` for visited folders and reads Variable attributes only for
   * matched nodes, bounded by depth, folder count, scanned count, and time.
   */
  async searchNodes(
    config: OpcUaConnectionConfig,
    parentNodeId: string,
    query: string,
    {
      limit = BROWSE_PAGE_DEFAULT,
      fresherThan = 0,
      maxFolders = SEARCH_MAX_FOLDERS,
      maxScanned = SEARCH_MAX_SCANNED,
      timeBudgetMs = SEARCH_TIME_BUDGET_MS,
    } = {},
  ): Promise<OpcUaBrowseResult> {
    try {
      resolveNodeId(parentNodeId);
    } catch {
      throw new BadRequestException(`Invalid OPC UA NodeId: ${parentNodeId}`);
    }
    const needle = query.trim().toLowerCase();
    const maxResults = Math.min(BROWSE_PAGE_MAX, Math.max(1, limit));
    if (!needle) return { truncated: false, nodes: [] };

    return this.withSession(config, async (session) => {
      const matched: Array<{ reference: ReferenceDescription; path: string[] }> =
        [];
      const seenNodes = new Set<string>();
      const seenParents = new Set<string>([parentNodeId]);
      const queue: Array<{ nodeId: string; path: string[]; depth: number }> = [
        { nodeId: parentNodeId, path: [], depth: 0 },
      ];
      const deferred: Array<{ nodeId: string; path: string[]; depth: number }> =
        [];
      const deadline = Date.now() + timeBudgetMs;
      const prefix = poolKey(config);
      let foldersVisited = 0;
      let scanned = 0;
      let truncated = false;

      while (
        (queue.length > 0 || deferred.length > 0) &&
        matched.length < maxResults
      ) {
        if (
          foldersVisited >= maxFolders ||
          scanned >= maxScanned ||
          Date.now() >= deadline
        ) {
          truncated = true;
          break;
        }
        const current = queue.length > 0 ? queue.shift()! : deferred.shift()!;
        foldersVisited += 1;

        const children = await this.cachedChildren(
          session,
          `${prefix}|${current.nodeId}`,
          current.nodeId,
          fresherThan,
        );
        if (children.truncated) truncated = true;

        for (const reference of children.references) {
          if (scanned >= maxScanned) {
            truncated = true;
            break;
          }
          const nodeId = reference.nodeId.toString();
          if (seenNodes.has(nodeId)) continue;
          seenNodes.add(nodeId);
          scanned += 1;

          const label = this.referenceLabel(reference);
          const browseName = reference.browseName.toString();
          const path = [...current.path, label];
          if (
            label.toLowerCase().includes(needle) ||
            browseName.toLowerCase().includes(needle) ||
            nodeId.toLowerCase().includes(needle)
          ) {
            if (matched.length < maxResults) {
              matched.push({ reference, path });
            } else {
              truncated = true;
              break;
            }
          }

          const browseable =
            reference.nodeClass === NodeClass.Object ||
            reference.nodeClass === NodeClass.View;
          if (browseable && !seenParents.has(nodeId)) {
            if (current.depth + 1 < SEARCH_MAX_DEPTH) {
              seenParents.add(nodeId);
              const next = { nodeId, path, depth: current.depth + 1 };
              if (nodeId === SERVER_DIAGNOSTICS_NODE_ID) {
                deferred.push(next);
              } else {
                queue.push(next);
              }
            } else {
              truncated = true;
            }
          }
        }
      }

      if (queue.length > 0 || deferred.length > 0) truncated = true;

      return { truncated, nodes: await this.describeNodes(session, matched) };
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
}
