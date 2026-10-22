import type { RuntimePermission } from '../types/runtime.types'

/** Runtime permission codes, in the order the role matrix shows them (same codes as the server). */
export const RUNTIME_PERMISSIONS = [
  'tags.write',
  'alarms.ack',
  'users.view',
  'users.manage',
] as const satisfies readonly RuntimePermission[]

/** Token lifetimes a project may choose (same limits as the server). */
export const RUNTIME_ACCESS_TOKEN_TTL_MINUTES = { min: 1, max: 1440 } as const
export const RUNTIME_REFRESH_TOKEN_TTL_DAYS = { min: 1, max: 365 } as const
