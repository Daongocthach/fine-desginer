import { describe, expect, it } from 'vitest'
import type { AgentUsage } from '../types'
import { quotaForModel, quotaTone, weeklyQuotaForModel } from './agent-usage.utils'

const window = (key: string, remainingPercent: number) => ({ key, label: key, remainingPercent, resetAt: null })
const usage: AgentUsage = {
  configured: true,
  fetchedAt: '2026-10-20T00:00:00.000Z',
  accounts: [
    {
      provider: 'antigravity',
      name: 'A',
      quotas: [window('gemini_session', 40), window('gemini_weekly', 90), window('claude_gpt_session', 5)],
    },
    { provider: 'antigravity', name: 'B', quotas: [window('gemini_session', 70), window('gemini-3.8-pro', 12)] },
  ],
}

describe('quotaForModel', () => {
  it('picks the best 5-hour window of the model family across accounts', () => {
    expect(quotaForModel(usage, 'ag/gemini-3.8-flash-low')?.remainingPercent).toBe(70)
    expect(quotaForModel(usage, 'ag/claude-sonnet-4-6')?.remainingPercent).toBe(5)
  })

  it('prefers a window of the model itself', () => {
    expect(quotaForModel(usage, 'ag/gemini-3.8-pro')?.remainingPercent).toBe(12)
  })

  it('ignores models of other providers and missing usage', () => {
    expect(quotaForModel(usage, 'gemini/gemini-3-flash')).toBeUndefined()
    expect(quotaForModel(undefined, 'ag/gemini-3.8-flash-low')).toBeUndefined()
  })

  it('reads the weekly window of the model family', () => {
    expect(weeklyQuotaForModel(usage, 'ag/gemini-3.8-pro')?.remainingPercent).toBe(90)
    expect(weeklyQuotaForModel(usage, 'ag/claude-sonnet-4-6')).toBeUndefined()
    expect(weeklyQuotaForModel(usage, 'gemini/gemini-3-flash')).toBeUndefined()
  })

  it('colors low quota', () => {
    expect(quotaTone(8)).toBe('text-destructive')
    expect(quotaTone(25)).toBe('text-amber-600')
    expect(quotaTone(80)).toBe('text-muted-foreground')
  })
})
