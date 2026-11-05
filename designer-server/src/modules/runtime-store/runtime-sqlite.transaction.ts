import type { DatabaseSync } from 'node:sqlite';
import type { RuntimeStoreService } from './runtime-store.service';

/** Transaction handle passed back to the same public account-store methods. */
export class RuntimeSqliteTransaction {
  private db?: DatabaseSync;
  private project?: string;
  private release?: () => void;
  private pending?: Promise<DatabaseSync>;
  private finished = false;

  constructor(private readonly store: RuntimeStoreService) {}

  async use(projectId: string): Promise<DatabaseSync> {
    if (this.finished) throw new Error('Runtime transaction is finished');
    const project = projectId.toLowerCase();
    if (this.project && this.project !== project)
      throw new Error('Runtime transaction cannot span projects');
    this.project = project;
    this.pending ??= this.begin(project);
    return this.pending;
  }

  private async begin(projectId: string): Promise<DatabaseSync> {
    this.release = await this.store.acquire(projectId);
    this.db = this.store.connection(projectId);
    this.db.exec('BEGIN IMMEDIATE');
    return this.db;
  }

  async finish(commit: boolean): Promise<void> {
    if (this.finished) return;
    this.finished = true;
    try {
      if (this.pending) {
        await this.pending;
        try {
          this.db!.exec(commit ? 'COMMIT' : 'ROLLBACK');
        } catch (error) {
          if (commit) this.db!.exec('ROLLBACK');
          throw error;
        }
      }
    } finally {
      this.release?.();
    }
  }
}
