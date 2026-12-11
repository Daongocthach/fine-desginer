/** One quota window of a provider account, e.g. "Gemini (5h)". */
export interface QuotaWindow {
  key: string;
  label: string;
  remainingPercent: number;
  resetAt: string | null;
}

export interface RouterAccountUsage {
  provider: string;
  name: string;
  plan?: string;
  quotas: QuotaWindow[];
  error?: string;
}

/** Remaining provider quota read from the 9Router dashboard. */
export interface RouterUsage {
  /** False when no dashboard password is configured. */
  configured: boolean;
  accounts: RouterAccountUsage[];
  message?: string;
  fetchedAt: string;
}

export function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** Quota windows of a 9Router usage reply ({quotas:{key:{remainingPercentage,…}}}). */
export function parseRouterQuotas(body: unknown): QuotaWindow[] {
  const root = record(body);
  const source = record(root.quotas ?? root);
  return Object.entries(source).flatMap(([key, value]) => {
    const item = record(value);
    const remaining = Number(item.remainingPercentage);
    if (item.remainingPercentage == null || !Number.isFinite(remaining))
      return [];
    return [
      {
        key,
        label: typeof item.displayName === 'string' ? item.displayName : key,
        remainingPercent: Math.round(Math.min(100, Math.max(0, remaining))),
        resetAt: typeof item.resetAt === 'string' ? item.resetAt : null,
      },
    ];
  });
}
