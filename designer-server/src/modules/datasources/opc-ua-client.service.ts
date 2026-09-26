import {
  BadGatewayException,
  BadRequestException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AttributeIds,
  ClientSession,
  MessageSecurityMode,
  NodeClass,
  OPCUAClient,
  SecurityPolicy,
  UserIdentityInfo,
  UserTokenType,
  resolveNodeId,
  type ReferenceDescription,
} from 'node-opcua';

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

@Injectable()
export class OpcUaClientService {
  constructor(private readonly config: ConfigService) {}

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

  async read(
    config: OpcUaConnectionConfig,
    nodeIds: string[],
  ): Promise<OpcUaReadResult[]> {
    if (nodeIds.length === 0) return [];

    return this.withSession(config, async (session) => {
      const dataValues = await session.read(
        nodeIds.map((nodeId) => ({ nodeId, attributeId: AttributeIds.Value })),
      );

      return dataValues.map((dataValue, index) => ({
        nodeId: nodeIds[index],
        value: this.serializableValue(dataValue.value?.value),
        quality: dataValue.statusCode.name,
        timestamp: (
          dataValue.sourceTimestamp ??
          dataValue.serverTimestamp ??
          new Date()
        ).toISOString(),
      }));
    });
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

      const variableIndexes = collected
        .map(({ reference }, index) =>
          reference.nodeClass === NodeClass.Variable ? index : -1,
        )
        .filter((index) => index >= 0);
      const attributes = variableIndexes.length
        ? await session.read(
            variableIndexes.flatMap((index) => [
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
            ]),
          )
        : [];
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

      return {
        truncated,
        nodes: collected.map(({ reference, path }, index) => {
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
        }),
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

  private async withSession<T>(
    config: OpcUaConnectionConfig,
    operation: (session: ClientSession) => Promise<T>,
  ): Promise<T> {
    const client = OPCUAClient.create({
      connectionStrategy: { initialDelay: 250, maxRetry: 1 },
      transportTimeout: config.connectionTimeoutMs,
      endpointMustExist: false,
      securityMode: config.securityMode,
      securityPolicy: config.securityPolicy,
    });
    let session: ClientSession | undefined;

    try {
      await client.connect(config.endpoint);
      session = await client.createSession(config.userIdentity);
      return await operation(session);
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      throw new BadGatewayException(
        'OPC UA server is unavailable or rejected the request',
        { cause: error },
      );
    } finally {
      if (session) await session.close().catch(() => undefined);
      await client.disconnect().catch(() => undefined);
    }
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
    const allowedHosts = this.config
      .get<string>('OPC_UA_ALLOWED_HOSTS', 'localhost,127.0.0.1,::1')
      .split(',')
      .map((host) =>
        host
          .trim()
          .replace(/^\[|\]$/g, '')
          .toLowerCase(),
      )
      .filter(Boolean);
    if (!allowedHosts.includes('*') && !allowedHosts.includes(hostname)) {
      throw new BadRequestException('OPC UA endpoint host is not allowed');
    }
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

  private serializableValue(value: unknown): unknown {
    if (typeof value === 'bigint') return value.toString();
    if (Buffer.isBuffer(value)) return value.toString('base64');
    if (ArrayBuffer.isView(value)) return Array.from(value as Uint8Array);
    if (Array.isArray(value))
      return value.map((item) => this.serializableValue(item));
    if (value instanceof Date) return value.toISOString();
    if (value && typeof value === 'object') {
      if ('toJSON' in value && typeof value.toJSON === 'function') {
        return value.toJSON();
      }
      return Object.fromEntries(
        Object.entries(value).map(([key, item]) => [
          key,
          this.serializableValue(item),
        ]),
      );
    }
    return value;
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
