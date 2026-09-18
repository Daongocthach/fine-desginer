export function usePermission(user, roles = []) {
  return roles.length === 0 || roles.includes(user?.role)
}
