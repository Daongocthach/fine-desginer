import {
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { DatabaseQueryService } from '../../database-connections/query/database-query.service';
import { ProjectDirectoryService } from '../../runtime-store/project-directory.service';
import { PrismaService } from '../../../database/prisma.service';
import type { TagValueConsumer } from '../dto/read-tag-values.dto';
import { TagWriteService } from '../tag-write.service';
import { bearerHeaders } from './http-api-bearer';
import { HttpApiClient, type HttpApiSendResult } from './http-api.client';
import { httpApiConfig, type HttpApiAuth } from './http-api.config';
import {
  saveToVariables,
  type HttpApiSavedVariable,
} from './http-api-save-variables';
import { HttpApiTokenReader } from './http-api-token-reader.service';
import type { HttpApiVars } from './http-api-vars';

export type HttpApiSendOutcome = HttpApiSendResult & {
  savedVariables?: HttpApiSavedVariable[];
};

type BearerAuth = Extract<HttpApiAuth, { type: 'bearer' }>;
type Context = { projectId: string; consumer: TagValueConsumer };

/**
 * Sends HTTP_API requests with the project's auth: a bearer token kept in an
 * internal variable, login/refresh functions that renew it, and
 * saveToVariables that stores answers. Login and refresh calls run one level
 * deep: they never log in or retry themselves.
 */
@Injectable()
export class HttpApiAuthService {
  private readonly logger = new Logger(HttpApiAuthService.name);
  /** Login/refresh calls in flight, by projectId and function name. */
  private readonly inflight = new Map<string, Promise<boolean>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly client: HttpApiClient,
    private readonly writer: TagWriteService,
    private readonly tokens: HttpApiTokenReader,
    @Optional() private readonly directory?: ProjectDirectoryService,
    @Optional() private readonly database?: DatabaseQueryService,
  ) {}

  /** Calls the saved HTTP_API `name` of a project with `vars`. */
  async callFunction(
    projectId: string,
    name: string,
    vars: HttpApiVars = {},
    consumer: TagValueConsumer = 'designer',
  ): Promise<HttpApiSendOutcome> {
    const datasource = await this.findFunction(projectId, name);
    const raw = (datasource.config as Record<string, unknown>) ?? {};
    // This capability must be explicitly saved on an API belonging to this project.
    // Never accept an operation, table name or SQL from the request's variables.
    if (raw.projectDirectoryOperation !== undefined) {
      if (!this.directory)
        throw new NotFoundException('Project directory unavailable');
      const json = await this.directory.call(
        projectId,
        raw.projectDirectoryOperation,
        vars,
      );
      return {
        success: true,
        status: 200,
        statusText: 'OK',
        durationMs: 0,
        headers: {},
        body: JSON.stringify(json),
        json,
        truncated: false,
      };
    }
    if (datasource.type === 'DATABASE_QUERY') {
      return this.callDatabaseQuery(projectId, raw);
    }
    return this.run(
      { projectId, consumer },
      (datasource.config as Record<string, unknown>) ?? {},
      vars,
      false,
    );
  }

  private async callDatabaseQuery(
    projectId: string,
    raw: Record<string, unknown>,
  ): Promise<HttpApiSendOutcome> {
    if (!this.database)
      throw new NotFoundException('Database query service unavailable');
    const connectionId =
      typeof raw.connectionId === 'string' ? raw.connectionId : '';
    const sql = typeof raw.sql === 'string' ? raw.sql : '';
    const outcome = await this.database.executeForRuntime({
      projectId,
      connectionId,
      sql,
      maxRows: 500,
    });
    if (!outcome.success) {
      return {
        success: false,
        durationMs: outcome.durationMs,
        message: outcome.message || 'Database query failed',
      };
    }
    const json = { status: true, data: outcome.rows };
    return {
      success: true,
      status: 200,
      statusText: 'OK',
      durationMs: outcome.durationMs,
      headers: {},
      body: JSON.stringify(json),
      json,
      truncated: false,
    };
  }

  /** Sends a request as it is being edited (not saved), with its auth. */
  sendConfig(
    projectId: string,
    raw: Record<string, unknown>,
    vars: HttpApiVars = {},
    consumer: TagValueConsumer = 'designer',
  ): Promise<HttpApiSendOutcome> {
    return this.run({ projectId, consumer }, raw, vars, false);
  }

  private async findFunction(projectId: string, name: string) {
    const httpDs = await this.prisma.datasource.findFirst({
      where: { projectId, type: 'HTTP_API', name },
    });
    if (httpDs) return httpDs;
    const dbDs = await this.prisma.datasource.findFirst({
      where: { projectId, type: 'DATABASE_QUERY', name },
    });
    if (!dbDs)
      throw new NotFoundException(`HTTP API "${name}" not found`);
    return dbDs;
  }

  /**
   * One request: bearer header (auto-login when the token is empty), then
   * one renew-and-retry on 401, then saveToVariables on a 2xx JSON answer.
   */
  private async run(
    context: Context,
    raw: Record<string, unknown>,
    vars: HttpApiVars,
    nested: boolean,
  ): Promise<HttpApiSendOutcome> {
    const config = httpApiConfig(raw);
    const bearer = config.auth.type === 'bearer' ? config.auth : undefined;
    let token = bearer ? await this.token(context, bearer.variable) : null;
    let loggedIn = false;
    if (bearer && !token && !nested && bearer.loginFunction) {
      loggedIn = true;
      await this.once(context, bearer.loginFunction);
      token = await this.token(context, bearer.variable);
    }
    let result = await this.client.send(
      raw,
      vars,
      bearerHeaders(config.headers, token),
    );
    if (
      bearer &&
      !nested &&
      !loggedIn &&
      isUnauthorized(result) &&
      (bearer.refreshFunction || bearer.loginFunction) &&
      (await this.renew(context, bearer))
    ) {
      const fresh = await this.token(context, bearer.variable);
      if (fresh)
        result = await this.client.send(
          raw,
          vars,
          bearerHeaders(config.headers, fresh),
        );
    }
    return this.save(context, config.saveToVariables, result);
  }

  /** Refresh first when set; login when refresh is missing or failed. */
  private async renew(context: Context, auth: BearerAuth): Promise<boolean> {
    if (
      auth.refreshFunction &&
      (await this.once(context, auth.refreshFunction))
    )
      return true;
    return auth.loginFunction ? this.once(context, auth.loginFunction) : false;
  }

  /** Runs a login/refresh function; concurrent callers share one call. */
  private once(context: Context, name: string): Promise<boolean> {
    const key = `${context.projectId}\n${name}`;
    let call = this.inflight.get(key);
    if (!call) {
      call = this.callNested(context, name).finally(() =>
        this.inflight.delete(key),
      );
      this.inflight.set(key, call);
    }
    return call;
  }

  /** True when the function answered 2xx; its own saveToVariables apply. */
  private async callNested(context: Context, name: string): Promise<boolean> {
    try {
      const datasource = await this.findFunction(context.projectId, name);
      const result = await this.run(
        context,
        (datasource.config as Record<string, unknown>) ?? {},
        {},
        true,
      );
      return result.success && result.status >= 200 && result.status <= 299;
    } catch {
      this.logger.warn(`Auth function "${name}" failed`);
      return false;
    }
  }

  private token(context: Context, name: string): Promise<string | null> {
    return this.tokens.read(context.projectId, name).catch(() => null);
  }

  private async save(
    context: Context,
    rules: { path: string; variable: string }[],
    result: HttpApiSendResult,
  ): Promise<HttpApiSendOutcome> {
    if (
      !rules.length ||
      !result.success ||
      result.status < 200 ||
      result.status > 299 ||
      result.json === undefined
    )
      return result;
    const savedVariables = await saveToVariables(
      this.writer,
      context.projectId,
      rules,
      context.consumer,
      result.json,
    );
    return savedVariables.length ? { ...result, savedVariables } : result;
  }
}

function isUnauthorized(result: HttpApiSendResult): boolean {
  return result.success && result.status === 401;
}
