import type { AccessTokenFormValues } from '../schemas/access-token.schema'
import type { CreateAccessTokenPayload } from '../types/access-token.types'

export const MCP_SERVER_NAME = 'fine-designer'
/** Shown in commands until a token is created. */
export const MCP_TOKEN_PLACEHOLDER = '<TOKEN>'

/** Absolute URL of the server's MCP endpoint, as seen from this browser. */
export function mcpServerUrl(apiUrl: string, origin: string): string {
  return new URL(`${apiUrl.replace(/\/$/, '')}/mcp`, `${origin}/`).toString()
}

/** Command that registers the server in Claude Code. */
export function claudeMcpCommand(url: string, token = MCP_TOKEN_PLACEHOLDER): string {
  return `claude mcp add --transport http ${MCP_SERVER_NAME} ${url} --header "Authorization: Bearer ${token}"`
}

/** `.vscode/mcp.json` that asks for the token once instead of storing it in the file. */
export function vscodeMcpConfig(url: string): string {
  return JSON.stringify(
    {
      servers: {
        [MCP_SERVER_NAME]: {
          type: 'http',
          url,
          headers: { Authorization: 'Bearer ${input:fine-designer-token}' },
        },
      },
      inputs: [
        {
          type: 'promptString',
          id: 'fine-designer-token',
          description: 'FINE Designer access token',
          password: true,
        },
      ],
    },
    null,
    2,
  )
}

export function toCreateAccessTokenPayload(values: AccessTokenFormValues): CreateAccessTokenPayload {
  return {
    name: values.name.trim(),
    scope: values.scope,
    ...(values.expiry === 'never' ? {} : { expiresInDays: Number(values.expiry) }),
  }
}
