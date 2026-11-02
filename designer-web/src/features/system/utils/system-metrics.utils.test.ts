import { describe, expect, it } from 'vitest'
import {
  formatBytes,
  formatUptimeCompact,
  getUsageBadgeVariant,
  getUsageLevel,
  getUsageProgressColor,
} from './system-metrics.utils'

describe('system-metrics.utils', () => {
  describe('formatBytes', () => {
    it('formats 0 and empty values properly', () => {
      expect(formatBytes(0)).toBe('0 B')
      expect(formatBytes(undefined)).toBe('--')
      expect(formatBytes(null)).toBe('--')
      expect(formatBytes(-10)).toBe('--')
    })

    it('formats bytes into KB, MB, GB properly', () => {
      expect(formatBytes(1024)).toBe('1.0 KB')
      expect(formatBytes(1024 * 1024 * 50)).toBe('50.0 MB')
      expect(formatBytes(17179869184)).toBe('16.0 GB')
    })
  })

  describe('formatUptimeCompact', () => {
    it('handles seconds, minutes, hours, days', () => {
      expect(formatUptimeCompact(undefined)).toBe('--')
      expect(formatUptimeCompact(null)).toBe('--')
      expect(formatUptimeCompact(45)).toBe('45s')
      expect(formatUptimeCompact(125)).toBe('2m 5s')
      expect(formatUptimeCompact(3665)).toBe('1h 1m')
      expect(formatUptimeCompact(90000)).toBe('1d 1h')
    })
  })

  describe('getUsageLevel and styling', () => {
    it('evaluates usage levels correctly', () => {
      expect(getUsageLevel(50)).toBe('normal')
      expect(getUsageLevel(75)).toBe('warning')
      expect(getUsageLevel(89.9)).toBe('warning')
      expect(getUsageLevel(90)).toBe('critical')
      expect(getUsageLevel(95)).toBe('critical')
      expect(getUsageLevel(undefined)).toBe('normal')
    })

    it('returns appropriate badge variants and progress colors', () => {
      expect(getUsageBadgeVariant('normal')).toBe('active')
      expect(getUsageBadgeVariant('warning')).toBe('warning')
      expect(getUsageBadgeVariant('critical')).toBe('destructive')

      expect(getUsageProgressColor('normal')).toBe('bg-primary')
      expect(getUsageProgressColor('warning')).toBe('bg-warning')
      expect(getUsageProgressColor('critical')).toBe('bg-destructive')
    })
  })
})
