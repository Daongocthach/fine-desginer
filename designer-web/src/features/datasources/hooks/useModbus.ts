import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { datasourceKeys } from '../datasources.keys'
import { writeModbus, createDatasource, readModbus, testModbusConnection, updateDatasource } from '../services'
import type {
  DatasourcePayload,
  DatasourceUpdatePayload,
  ModbusReadRequest,
  ModbusWriteRequest,
  ModbusTestRequest,
  ModbusTestResult,
} from '../types'

/**
 * Creates a Modbus TCP connection without testing it: creating and testing
 * are separate actions, so a PLC that is offline never blocks the create.
 */
export function useCreateModbusDatasource(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: DatasourcePayload) => createDatasource(projectId, payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: datasourceKeys.list(projectId) }),
  })
}

/** Saves Modbus settings; an earlier test result no longer describes the connection. */
export function useUpdateModbusDatasource(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: DatasourceUpdatePayload }) =>
      updateDatasource(projectId, id, payload),
    onSuccess: (_datasource, { id, payload }) => {
      if (payload.config) queryClient.removeQueries({ queryKey: datasourceKeys.modbusTest(projectId, id) })
      return queryClient.invalidateQueries({ queryKey: datasourceKeys.list(projectId) })
    },
  })
}

/**
 * The last explicit test of a connection in this browser session. It is never
 * fetched by itself (tests reach the PLC), only written by `useModbusTest`.
 */
export function useModbusTestResult(projectId: string, datasourceId: string | undefined) {
  return useQuery<ModbusTestResult | null>({
    queryKey: datasourceKeys.modbusTest(projectId, datasourceId ?? ''),
    queryFn: () => null,
    enabled: false,
    staleTime: Infinity,
    gcTime: 30 * 60_000,
  })
}

export interface ModbusTestVariables {
  datasourceId: string
  request?: ModbusTestRequest
}

/** Runs a Modbus connection test and keeps its result for the sidebar and dialogs. */
export function useModbusTest(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ datasourceId, request = {} }: ModbusTestVariables) =>
      testModbusConnection(projectId, datasourceId, request),
    onSuccess: (result, { datasourceId }) =>
      queryClient.setQueryData(datasourceKeys.modbusTest(projectId, datasourceId), result),
  })
}

/** Reads registers/bits (or one decoded value) of a Modbus connection. */
export function useModbusRead(projectId: string, datasourceId: string) {
  return useMutation({
    mutationFn: (request: ModbusReadRequest) => readModbus(projectId, datasourceId, request),
  })
}

export function useModbusWrite(projectId: string, datasourceId: string) {
  return useMutation({
    mutationFn: (request: ModbusWriteRequest) => writeModbus(projectId, datasourceId, request),
    retry: false,
  })
}
