import type {
  DatasourceDriver,
  DriverDatasource,
  DriverTagInput,
} from './datasource-driver';
import type { ReaderState } from './reader-state';
import { CellTableReader, cellAddress } from './cell-table-reader';
import {
  HttpApiClient,
  type HttpApiOutcome,
} from '../http-api/http-api.client';
import { httpApiConfig, type HttpApiConfig } from '../http-api/http-api.config';

/** Tags only read; PUT and DELETE are refused before any request is sent. */
const TAG_METHODS = ['GET', 'POST'];

function refusedForTags(): HttpApiOutcome {
  return {
    success: false,
    message: 'Method not supported for tags',
    columns: [],
    rows: [],
    truncated: false,
  };
}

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
  /** One tag read: refuses methods that are not for reading. */
  private readOutcome(config: HttpApiConfig): Promise<HttpApiOutcome> {
    return TAG_METHODS.includes(config.method)
      ? this.client.execute(config)
      : Promise.resolve(refusedForTags());
  }
  async test(datasource: DriverDatasource) {
    const result = await this.readOutcome(
      httpApiConfig(datasource.config as Record<string, unknown>),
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
      () => this.readOutcome(config),
      state,
      config,
      'HTTP request failed',
      'HTTP API result truncated',
    );
  }
}
