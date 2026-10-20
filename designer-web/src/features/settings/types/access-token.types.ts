/** READ: read tools only. WRITE: may also save changes (still capped by project permission). */
export type AccessTokenScope = 'READ' | 'WRITE'

/** Personal access token of an MCP client (Claude Code, VSCode...); the secret itself is never listed. */
export interface AccessToken {
  id: string
  name: string
  /** First characters of the token, to tell tokens apart. */
  prefix: string
  scope: AccessTokenScope
  expiresAt: string | null
  lastUsedAt: string | null
  createdAt: string
}

/** Creation response: the only time the token is returned. */
export interface CreatedAccessToken extends AccessToken {
  token: string
}

export interface CreateAccessTokenPayload {
  name: string
  scope: AccessTokenScope
  expiresInDays?: number
}
