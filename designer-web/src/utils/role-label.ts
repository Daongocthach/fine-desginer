import type { TFunction } from 'i18next'

export function getRoleLabel(t: TFunction, role: string, fallback = role) {
  return t(`roles.names.${role}`, { defaultValue: fallback })
}
