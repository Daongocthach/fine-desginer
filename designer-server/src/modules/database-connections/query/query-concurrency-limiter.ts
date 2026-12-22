/** Global and per-key limit of running DATA_TABLE queries. */
export const MAX_CONCURRENT_QUERIES = 64;
export const MAX_CONCURRENT_QUERIES_PER_CONNECTION = 16;

export class QueryConcurrencyLimiter {
  private active = 0;
  private readonly perKey = new Map<string, number>();

  constructor(
    private readonly globalMax = MAX_CONCURRENT_QUERIES,
    private readonly keyMax = MAX_CONCURRENT_QUERIES_PER_CONNECTION,
  ) {}

  /** A release function, or null when a limit is reached. */
  tryAcquire(key: string): (() => void) | null {
    const current = this.perKey.get(key) ?? 0;
    if (this.active >= this.globalMax || current >= this.keyMax) return null;
    this.active++;
    this.perKey.set(key, current + 1);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.active = Math.max(0, this.active - 1);
      const count = this.perKey.get(key) ?? 0;
      if (count <= 1) this.perKey.delete(key);
      else this.perKey.set(key, count - 1);
    };
  }

  activeCount(key?: string): number {
    return key ? (this.perKey.get(key) ?? 0) : this.active;
  }
}
