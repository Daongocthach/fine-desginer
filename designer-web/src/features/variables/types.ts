/** Data types of an internal variable (server: VARIABLE_DATA_TYPES). */
export const VARIABLE_DATA_TYPES = ['NUMBER', 'STRING', 'BOOLEAN', 'JSON'] as const

export type VariableDataType = (typeof VARIABLE_DATA_TYPES)[number]

/**
 * PROJECT: the server keeps the value, shared by every client. SESSION: the value
 * lives only in the running client (one screen or preview tab); the server never stores it.
 */
export const VARIABLE_SCOPES = ['PROJECT', 'SESSION'] as const

export type VariableScope = (typeof VARIABLE_SCOPES)[number]

/**
 * Internal variable of a project: a tag of the project's INTERNAL datasource
 * with only a name and a data type. Its value starts as null and is written by
 * scripts (`ctx.setVar`) or write actions; widgets bind it like any tag.
 */
export interface ProjectVariable {
  id: string
  projectId: string
  datasourceId: string
  name: string
  dataType: VariableDataType
  scope: VariableScope
  access: string
  createdAt: string
  updatedAt: string
}

export interface VariablePayload {
  name: string
  dataType: VariableDataType
  scope?: VariableScope
}

/** Writes a variable by name; rejects with the server message on failure. */
export type VariableWriter = (name: string, value: unknown) => Promise<void>
