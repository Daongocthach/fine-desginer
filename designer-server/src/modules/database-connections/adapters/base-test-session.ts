import type { RawQueryResult } from '../query/query-result';
import { DatabaseTestSession } from './database-adapter.interface';

export abstract class BaseTestSession implements DatabaseTestSession {
  protected aborted = false;
  protected ended = false;

  private closedResolve!: () => void;
  protected readonly closedPromise = new Promise<void>((resolve) => {
    this.closedResolve = resolve;
  });

  abstract connect(): Promise<void>;
  abstract ping(): Promise<void>;
  abstract query(sql: string, maxRows: number): Promise<RawQueryResult>;
  abstract close(): Promise<void>;
  abstract destroy(): void;

  isClosed(): boolean {
    return this.aborted || this.ended;
  }

  whenClosed(): Promise<void> {
    return this.closedPromise;
  }

  protected markClosed(): void {
    this.ended = true;
    this.closedResolve();
  }
}
