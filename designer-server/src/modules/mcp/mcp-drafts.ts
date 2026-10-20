/**
 * In-memory drafts of MCP clients, one per user and screen. The HTTP
 * transport is stateless, so the draft is what ties tool calls together;
 * it is lost on restart (nothing is stored before `apply_changes`).
 */
export class McpDraftStore<T> {
  private readonly entries = new Map<
    string,
    { userId: string; value: T; touchedAt: number }
  >();

  constructor(
    private readonly ttlMs = 2 * 60 * 60 * 1000,
    private readonly maxPerUser = 10,
    private readonly now: () => number = Date.now,
  ) {}

  get(userId: string, screenId: string): T | undefined {
    this.prune();
    const entry = this.entries.get(this.key(userId, screenId));
    if (!entry) return undefined;
    entry.touchedAt = this.now();
    return entry.value;
  }

  set(userId: string, screenId: string, value: T) {
    this.prune();
    this.entries.set(this.key(userId, screenId), {
      userId,
      value,
      touchedAt: this.now(),
    });
    const own = [...this.entries.entries()]
      .filter(([, entry]) => entry.userId === userId)
      .sort((a, b) => a[1].touchedAt - b[1].touchedAt);
    for (const [key] of own.slice(0, Math.max(0, own.length - this.maxPerUser)))
      this.entries.delete(key);
  }

  delete(userId: string, screenId: string) {
    return this.entries.delete(this.key(userId, screenId));
  }

  private prune() {
    const oldest = this.now() - this.ttlMs;
    for (const [key, entry] of this.entries)
      if (entry.touchedAt < oldest) this.entries.delete(key);
  }

  private key(userId: string, screenId: string) {
    return `${userId}:${screenId}`;
  }
}
