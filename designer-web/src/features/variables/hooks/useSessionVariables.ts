import { useCallback, useMemo, useRef, useState } from 'react'
import type { ScriptWriters } from '@/features/project-code/components/ScriptRuntime'
import type { TagValueSnapshot } from '@/features/tags/types'
import type { TagWriter } from '@/features/widgets/types'
import type { VariableWriter } from '../types'
import {
  coerceSessionValue,
  mergeSessionValues,
  sessionInitialValue,
  sessionNameKey,
  type SessionValues,
  type SessionVariable,
} from '../utils/session-variables.utils'
import { useProjectVariables } from './useVariables'

const NO_VARIABLES: SessionVariable[] = []

export interface SessionVariables {
  /** Tag IDs of the session variables: they are never sent to the server. */
  tagIds: ReadonlySet<string>
  /** Snapshot with each session variable's client value added. */
  mergeValues: (snapshot: TagValueSnapshot) => TagValueSnapshot
  /** Tag writer that keeps session variable writes in this client. */
  wrapTagWriter: (writer: TagWriter) => TagWriter
  /** Variable writer (`ctx.setVar` context) that keeps session variable writes in this client. */
  wrapVariableWriter: (writer: VariableWriter) => VariableWriter
  /** Script writers: writeTag, getVar and setVar of session variables stay in this client. */
  wrapScriptWriters: (writers: ScriptWriters | null) => ScriptWriters | null
}

/** Session variables of a project, as the runtime and preview need them (`{ id, name, dataType }`). */
export function useProjectSessionVariables(projectId: string | undefined): SessionVariable[] {
  const query = useProjectVariables(projectId)
  return useMemo(
    () =>
      (query.data ?? [])
        .filter((variable) => variable.scope === 'SESSION')
        .map(({ id, name, dataType }) => ({ id, name, dataType })),
    [query.data],
  )
}

/**
 * Session variables of one running client (a runtime screen or a preview tab).
 * Their values are kept in memory only: every client has its own, they survive
 * screen changes in the same client, and writes are not sent to the server.
 */
export function useSessionVariables(variables: readonly SessionVariable[] | undefined): SessionVariables {
  const list = variables ?? NO_VARIABLES
  const [values, setValues] = useState<SessionValues>({})
  // Latest values for callbacks that must not change identity on every write.
  const latest = useRef<SessionValues>(values)

  const byId = useMemo(() => new Map(list.map((variable) => [variable.id, variable])), [list])
  const byName = useMemo(() => new Map(list.map((variable) => [sessionNameKey(variable.name), variable])), [list])
  const tagIds = useMemo(() => new Set(list.map((variable) => variable.id)), [list])

  // Throws (rejects) when the value does not fit the variable type.
  const writeLocal = useCallback(async (variable: SessionVariable, raw: unknown) => {
    const value = coerceSessionValue(variable.dataType, raw)
    const next: SessionValues = {
      ...latest.current,
      [variable.id]: { value, timestamp: new Date().toISOString() },
    }
    latest.current = next
    setValues(next)
  }, [])

  return useMemo<SessionVariables>(() => {
    const byVariableName = (name: string) => byName.get(sessionNameKey(name))
    return {
      tagIds,
      mergeValues: (snapshot) => mergeSessionValues(snapshot, list, values),
      wrapTagWriter: (writer) => (tagId, value) => {
        const variable = byId.get(tagId)
        if (!variable) return writer(tagId, value)
        return writeLocal(variable, value).then(
          () => true,
          () => false,
        )
      },
      wrapVariableWriter: (writer) => (name, value) => {
        const variable = byVariableName(name)
        return variable ? writeLocal(variable, value) : writer(name, value)
      },
      wrapScriptWriters: (writers) =>
        writers && {
          ...writers,
          writeTag: (tagId, value) => {
            const variable = byId.get(tagId)
            return variable ? writeLocal(variable, value) : writers.writeTag(tagId, value)
          },
          getVar: async (name) => {
            const variable = byVariableName(name)
            return variable
              ? (latest.current[variable.id]?.value ?? sessionInitialValue(variable.dataType))
              : writers.getVar(name)
          },
          setVar: (name, value) => {
            const variable = byVariableName(name)
            return variable ? writeLocal(variable, value) : writers.setVar(name, value)
          },
        },
    }
  }, [byId, byName, list, tagIds, values, writeLocal])
}
