import type {
  DatasourceDriver,
  DriverDatasource,
  DriverTagInput,
} from './datasource-driver';
import type { ReaderState } from './reader-state';
import { CellTableReader, cellAddress } from './cell-table-reader';
import { HttpApiClient } from '../http-api/http-api.client';
import { httpApiConfig } from '../http-api/http-api.config';

export class HttpApiDriver implements DatasourceDriver {
  readonly id = 'http';
  readonly types = ['HTTP_API'];
  readonly live = true;
  readonly configHasSecrets = false;
  constructor(private readonly client = new HttpApiClient()) {}
  normalizeConfig(_type: string, config: Record<string, unknown>) {
    return httpApiConfig(config);
  }
  endpointKey() {
    return null;
  }
  async release(): Promise<void> {
    /* No persistent connection. */
  }
  normalizeTag(tag: DriverTagInput) {
    const [key, column] = cellAddress(tag.address);
    const address = `${encodeURIComponent(key)}/${encodeURIComponent(column)}`;
    return {
      address,
      externalId: address,
      dataType: tag.dataType,
      access: 'READ',
      config: {},
    };
  }
  async test(datasource: DriverDatasource) {
    const result = await this.client.execute(
      datasource.config as Record<string, unknown>,
    );
    const connected = result.success && !result.truncated;
    return {
      datasourceId: datasource.id,
      name: datasource.name,
      type: 'HTTP_API',
      supported: true,
      connected,
      status: connected ? 'CONNECTED' : 'ERROR',
      tagCount: datasource._count.tags,
      checkedAt: new Date().toISOString(),
      message: result.truncated
        ? 'HTTP API result truncated'
        : (result.message ?? (connected ? 'Connected' : 'HTTP request failed')),
    };
  }
  createReader(state: ReaderState) {
    const config = httpApiConfig(state.rawConfig as Record<string, unknown>);
    return new CellTableReader(
      () => this.client.execute(config),
      state,
      config,
      'HTTP request failed',
      'HTTP API result truncated',
    );
  }
}
