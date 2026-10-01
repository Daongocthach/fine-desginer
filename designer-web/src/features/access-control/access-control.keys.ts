export const accessControlKeys = {
  all: ['access-control'] as const,
  matrix: () => [...accessControlKeys.all, 'matrix'] as const,
  roles: () => [...accessControlKeys.all, 'roles'] as const,
}
