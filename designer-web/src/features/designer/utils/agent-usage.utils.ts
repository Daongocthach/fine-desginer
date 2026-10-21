import type { AgentQuotaWindow, AgentUsage } from '../types'

/** 9Router model prefixes served by Antigravity accounts. */
const ANTIGRAVITY_PREFIXES = ['ag/', 'antigravity/']

/**
 * Quota that limits a model right now: its own window when the account lists
 * one, else the 5-hour window of its family (Gemini, or Claude & GPT). 9Router
 * falls back across accounts, so the account with the most left counts.
 */
export function quotaForModel(usage: AgentUsage | undefined, modelId: string): AgentQuotaWindow | undefined {
  const prefix = ANTIGRAVITY_PREFIXES.find((item) => modelId.startsWith(item))
  if (!usage?.accounts.length || !prefix) return undefined
  const name = modelId.slice(prefix.length)
  const family = /claude|gpt/i.test(name) ? 'claude_gpt' : 'gemini'
  const windows = usage.accounts.flatMap((account) => account.quotas)
  const matching = windows.filter((item) => item.key === name)
  const candidates = matching.length
    ? matching
    : windows.filter((item) => item.key.startsWith(`${family}_`) && !item.key.endsWith('_weekly'))
  return candidates.reduce<AgentQuotaWindow | undefined>(
    (best, item) => (!best || item.remainingPercent > best.remainingPercent ? item : best),
    undefined,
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
