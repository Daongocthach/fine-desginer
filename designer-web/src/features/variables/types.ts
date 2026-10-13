/** Data types of an internal variable (server: VARIABLE_DATA_TYPES). */
export const VARIABLE_DATA_TYPES = ['NUMBER', 'STRING', 'BOOLEAN', 'JSON'] as const

export type VariableDataType = (typeof VARIABLE_DATA_TYPES)[number]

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
  access: string
  createdAt: string
  updatedAt: string
}

export interface VariablePayload {
  name: string
  dataType: VariableDataType
}

/** Writes a variable by name; rejects with the server message on failure. */
export type VariableWriter = (name: string, value: unknown) => Promise<void>
