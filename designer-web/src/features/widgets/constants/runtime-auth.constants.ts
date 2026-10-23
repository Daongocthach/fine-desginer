/** Fields of the sign-in and registration forms an INPUT widget can be (`config.authField`). */
export const AUTH_FIELDS = ['employeeCode', 'password', 'confirmPassword', 'department', 'workshop'] as const
export type AuthField = (typeof AUTH_FIELDS)[number]

/** Fields typed as passwords (masked). */
export const SECRET_AUTH_FIELDS: readonly AuthField[] = ['password', 'confirmPassword']

/** Event actions that act on runtime accounts (see `RuntimeAuthControls`). */
export const AUTH_ACTION_TYPES = ['LOGIN', 'LOGOUT', 'REGISTER', 'MANAGE_ACCOUNTS'] as const
export type AuthActionType = (typeof AUTH_ACTION_TYPES)[number]
