import { describe, expect, it } from 'vitest'
import { claudeMcpCommand, mcpServerUrl, toCreateAccessTokenPayload, vscodeMcpConfig } from './mcp-setup.utils'

describe('mcp-setup.utils', () => {
  it('resolves the MCP endpoint from a relative or absolute API URL', () => {
    expect(mcpServerUrl('/api', 'http://localhost:5173')).toBe('http://localhost:5173/api/mcp')
    expect(mcpServerUrl('https://scada.factory.local/api/', 'http://ignored')).toBe(
      'https://scada.factory.local/api/mcp',
    )
  })

  it('builds the Claude Code command with a placeholder or the token', () => {
    const url = 'http://host/api/mcp'
    expect(claudeMcpCommand(url)).toBe(
      'claude mcp add --transport http fine-designer http://host/api/mcp --header "Authorization: Bearer <TOKEN>"',
    )
    expect(claudeMcpCommand(url, 'fdp_abc')).toContain('Bearer fdp_abc"')
  })

  it('keeps the token out of the VSCode config', () => {
    const config = JSON.parse(vscodeMcpConfig('http://host/api/mcp')) as {
      servers: Record<string, { url: string; headers: Record<string, string> }>
    }
    expect(config.servers['fine-designer'].url).toBe('http://host/api/mcp')
    expect(config.servers['fine-designer'].headers.Authorization).toBe('Bearer ${input:fine-designer-token}')
  })

  it('maps the form to the create payload', () => {
    expect(toCreateAccessTokenPayload({ name: ' Laptop ', scope: 'WRITE', expiry: '90' })).toEqual({
      name: 'Laptop',
      scope: 'WRITE',
      expiresInDays: 90,
    })
    expect(toCreateAccessTokenPayload({ name: 'CI', scope: 'READ', expiry: 'never' })).toEqual({
      name: 'CI',
      scope: 'READ',
    })
  })
})
