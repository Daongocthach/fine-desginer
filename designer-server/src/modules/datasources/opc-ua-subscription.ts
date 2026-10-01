import {
  AttributeIds,
  type ClientMonitoredItemGroup,
  type ClientSubscription,
  type DataValue,
  TimestampsToReturn,
  resolveNodeId,
} from 'node-opcua';
import type { OpcUaReadResult } from './opc-ua-client.service';
import { OPC_UA_SAMPLING_INTERVAL_MS } from './tag-values.constants';

export interface OpcUaSubscriptionHandlers {
  /** Data changes reported by the server, including the initial values. */
  onChanges(readings: OpcUaReadResult[]): void;
  /** The subscription ended (session lost, server terminated it, closed). */
  onClosed(error?: Error): void;
}

interface MonitoredGroup {
  group: ClientMonitoredItemGroup;
  nodeIds: string[];
}

/**
 * One OPC UA subscription on a pooled session. `sync` keeps its monitored
 * items equal to the nodes clients watch; the server then reports only
 * changed values instead of being read every interval.
 *
 * Items are created in groups (one CreateMonitoredItems call each). A group is
 * deleted when none of its nodes is watched any more, and rebuilt when fewer
 * than half are, so removing single nodes does not cost one call each.
 */
export class OpcUaSubscription {
  private readonly groups = new Set<MonitoredGroup>();
  /** Node -> group that monitors it. */
  private readonly monitored = new Map<string, MonitoredGroup>();
  /** Nodes the server refused (or invalid NodeIds); not retried while watched. */
  private readonly rejected = new Map<string, OpcUaReadResult>();
  private ended = false;

  constructor(
    private readonly subscription: ClientSubscription,
    private readonly itemsPerCall: number,
    private readonly handlers: OpcUaSubscriptionHandlers,
    private readonly onEnded: (subscription: OpcUaSubscription) => void,
  ) {
    subscription.on('terminated', () => this.end());
    subscription.on('internal_error', (error: Error) => this.end(error));
    subscription.on('status_changed', (status) => {
      if (status.isBad())
        this.end(new Error(`OPC UA subscription ${status.name}`));
    });
  }

  get closed(): boolean {
    return this.ended;
  }

  /** Nodes currently monitored or refused, for tests and diagnostics. */
  get size(): number {
    return this.monitored.size + this.rejected.size;
  }

  /**
   * Monitors exactly `nodeIds`. Returns readings with a bad quality for nodes
   * that cannot be monitored, once, when they are first refused.
   */
  async sync(nodeIds: string[]): Promise<OpcUaReadResult[]> {
    if (this.ended) throw new Error('OPC UA subscription is closed');
    const wanted = new Set(nodeIds);
    for (const nodeId of this.rejected.keys())
      if (!wanted.has(nodeId)) this.rejected.delete(nodeId);

    const toAdd: string[] = [];
    for (const entry of this.groups) {
      const kept = entry.nodeIds.filter((nodeId) => wanted.has(nodeId));
      if (kept.length * 2 >= entry.nodeIds.length) continue;
      await this.remove(entry);
      toAdd.push(...kept);
    }
    for (const nodeId of wanted)
      if (!this.monitored.has(nodeId) && !this.rejected.has(nodeId))
        toAdd.push(nodeId);

    const refused: OpcUaReadResult[] = [];
    const valid: string[] = [];
    for (const nodeId of toAdd) {
      try {
        resolveNodeId(nodeId);
        valid.push(nodeId);
      } catch {
        refused.push(this.refuse(nodeId, 'BadNodeIdInvalid'));
      }
    }
    for (let start = 0; start < valid.length; start += this.itemsPerCall)
      refused.push(
        ...(await this.add(valid.slice(start, start + this.itemsPerCall))),
      );
    return refused;
  }

  async close(): Promise<void> {
    if (this.ended) return;
    this.end();
    await this.subscription.terminate().catch(() => undefined);
  }

  /** Called by the session pool when the session is gone. */
  end(error?: Error): void {
    if (this.ended) return;
    this.ended = true;
    for (const entry of this.groups) entry.group.removeAllListeners();
    this.groups.clear();
    this.monitored.clear();
    this.rejected.clear();
    this.subscription.removeAllListeners();
    this.onEnded(this);
    this.handlers.onClosed(error);
  }

  private async add(nodeIds: string[]): Promise<OpcUaReadResult[]> {
    const group = await this.subscription.monitorItems(
      nodeIds.map((nodeId) => ({ nodeId, attributeId: AttributeIds.Value })),
      {
        samplingInterval: OPC_UA_SAMPLING_INTERVAL_MS,
        discardOldest: true,
        queueSize: 1,
      },
      TimestampsToReturn.Both,
    );
    if (this.ended) {
      await group.terminate().catch(() => undefined);
      return [];
    }
    const entry: MonitoredGroup = { group, nodeIds };
    group.on('changed', (_item, dataValue: DataValue, index: number) => {
      const nodeId = entry.nodeIds[index];
      if (nodeId !== undefined && !this.ended)
        this.handlers.onChanges([toReading(nodeId, dataValue)]);
    });
    this.groups.add(entry);

    const refused: OpcUaReadResult[] = [];
    group.monitoredItems.forEach((item, index) => {
      const nodeId = nodeIds[index];
      if (item.statusCode.isGood()) this.monitored.set(nodeId, entry);
      else refused.push(this.refuse(nodeId, item.statusCode.name));
    });
    return refused;
  }

  private async remove(entry: MonitoredGroup): Promise<void> {
    this.groups.delete(entry);
    entry.group.removeAllListeners();
    for (const nodeId of entry.nodeIds)
      if (this.monitored.get(nodeId) === entry) this.monitored.delete(nodeId);
    await entry.group.terminate();
  }

  private refuse(nodeId: string, quality: string): OpcUaReadResult {
    const reading: OpcUaReadResult = {
      nodeId,
      value: null,
      quality,
      timestamp: new Date().toISOString(),
    };
    this.rejected.set(nodeId, reading);
    return reading;
  }
}

/** A DataValue as a JSON-safe reading. */
export function toReading(
  nodeId: string,
  dataValue: DataValue,
): OpcUaReadResult {
  return {
    nodeId,
    value: serializableValue(dataValue.value?.value),
    quality: dataValue.statusCode.name,
    timestamp: (
      dataValue.sourceTimestamp ??
      dataValue.serverTimestamp ??
      new Date()
    ).toISOString(),
  };
}

export function serializableValue(value: unknown): unknown {
  if (typeof value === 'bigint') return value.toString();
  if (Buffer.isBuffer(value)) return value.toString('base64');
  if (ArrayBuffer.isView(value)) return Array.from(value as Uint8Array);
  if (Array.isArray(value)) return value.map((item) => serializableValue(item));
  if (value instanceof Date) return value.toISOString();
  if (value && typeof value === 'object') {
    if ('toJSON' in value && typeof value.toJSON === 'function') {
      return value.toJSON();
    }
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        serializableValue(item),
      ]),
    );
  }
  return value;
}
