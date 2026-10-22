import type { AgentQuotaWindow, AgentUsage } from '../types'

/** 9Router model prefixes served by Antigravity accounts. */
const ANTIGRAVITY_PREFIXES = ['ag/', 'antigravity/']

/** Antigravity model name and quota family ('gemini' or 'claude_gpt') of a model id. */
function antigravityModel(modelId: string) {
  const prefix = ANTIGRAVITY_PREFIXES.find((item) => modelId.startsWith(item))
  if (!prefix) return undefined
  const name = modelId.slice(prefix.length)
  return { name, family: /claude|gpt/i.test(name) ? 'claude_gpt' : 'gemini' }
}

/** 9Router falls back across accounts, so the window with the most left counts. */
function bestWindow(windows: AgentQuotaWindow[]) {
  return windows.reduce<AgentQuotaWindow | undefined>(
    (best, item) => (!best || item.remainingPercent > best.remainingPercent ? item : best),
    undefined,
  )
}

/**
 * Quota that limits a model right now: its own window when the account lists
 * one, else the 5-hour window of its family (Gemini, or Claude & GPT).
 */
export function quotaForModel(usage: AgentUsage | undefined, modelId: string): AgentQuotaWindow | undefined {
  const model = antigravityModel(modelId)
  if (!usage?.accounts.length || !model) return undefined
  const windows = usage.accounts.flatMap((account) => account.quotas)
  const matching = windows.filter((item) => item.key === model.name)
  return bestWindow(
    matching.length
      ? matching
      : windows.filter((item) => item.key.startsWith(`${model.family}_`) && !item.key.endsWith('_weekly')),
  )
}

/** Weekly window of a model's family, e.g. `gemini_weekly`. */
export function weeklyQuotaForModel(usage: AgentUsage | undefined, modelId: string): AgentQuotaWindow | undefined {
  const model = antigravityModel(modelId)
  if (!usage?.accounts.length || !model) return undefined
  return bestWindow(
    usage.accounts
      .flatMap((account) => account.quotas)
      .filter((item) => item.key.startsWith(`${model.family}_`) && item.key.endsWith('_weekly')),
  )
}

/** Text color for a remaining percentage. */
export function quotaTone(remainingPercent: number) {
  return remainingPercent <= 10
    ? 'text-destructive'
    : remainingPercent <= 30
      ? 'text-amber-600'
      : 'text-muted-foreground'
}
