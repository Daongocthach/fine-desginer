import { describe, expect, it } from 'vitest'
import { formatRuntimeHost, formatRuntimeHostPort, runtimePublicUrl } from './runtime-port.utils'

describe('runtime-port.utils', () => {
  describe('formatRuntimeHost', () => {
    it('returns IPv4 or domain hostname untouched', () => {
      expect(formatRuntimeHost('192.168.1.50')).toBe('192.168.1.50')
      expect(formatRuntimeHost('scada.plant.local')).toBe('scada.plant.local')
      expect(formatRuntimeHost('localhost')).toBe('localhost')
    })

    it('brackets raw IPv6 addresses', () => {
      expect(formatRuntimeHost('::1')).toBe('[::1]')
      expect(formatRuntimeHost('2001:db8::1')).toBe('[2001:db8::1]')
      expect(formatRuntimeHost('fe80::1ff:fe23:4567:890a')).toBe('[fe80::1ff:fe23:4567:890a]')
    })

    it('preserves already bracketed IPv6 addresses', () => {
      expect(formatRuntimeHost('[::1]')).toBe('[::1]')
      expect(formatRuntimeHost('[2001:db8::1]')).toBe('[2001:db8::1]')
    })
  })

  describe('formatRuntimeHostPort', () => {
    it('returns null when runtimePort is missing or null', () => {
      expect(formatRuntimeHostPort(null)).toBeNull()
      expect(formatRuntimeHostPort(undefined)).toBeNull()
      expect(formatRuntimeHostPort({ runtimePort: null })).toBeNull()
      expect(formatRuntimeHostPort({})).toBeNull()
    })

    it('returns host:port for assigned port', () => {
      expect(formatRuntimeHostPort({ runtimePort: 9001 }, '192.168.1.20')).toBe('192.168.1.20:9001')
      expect(formatRuntimeHostPort({ runtimePort: 9005 }, '::1')).toBe('[::1]:9005')
      expect(formatRuntimeHostPort({ runtimePort: 9005 }, '[::1]')).toBe('[::1]:9005')
    })
  })

  describe('runtimePublicUrl', () => {
    it('returns dedicated HTTP URL when runtimePort is present', () => {
      expect(runtimePublicUrl({ id: 'p1', runtimePort: 9001 }, '10.10.1.20')).toBe('http://10.10.1.20:9001/')
      expect(runtimePublicUrl({ id: 'p1', runtimePort: 9002 }, '::1')).toBe('http://[::1]:9002/')
      expect(runtimePublicUrl({ id: 'p1', runtimePort: 9003 }, 'localhost')).toBe('http://localhost:9003/')
    })

    it('falls back to paths.runtime when runtimePort is null or missing', () => {
      expect(runtimePublicUrl({ id: 'p1', runtimePort: null })).toBe('/runtime/p1')
      expect(runtimePublicUrl({ id: 'p2' })).toBe('/runtime/p2')
      expect(runtimePublicUrl(null)).toBe('/runtime/')
    })
  })
})
