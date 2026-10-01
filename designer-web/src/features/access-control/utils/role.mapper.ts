import type { RoleFormValues } from '../schemas'
import type { CreateRolePayload } from '../types'

/** An empty description is not sent. */
export function toCreateRolePayload({ code, name, description }: RoleFormValues): CreateRolePayload {
  return { code, name, ...(description ? { description } : {}) }
}
