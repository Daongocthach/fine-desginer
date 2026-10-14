import {
  CreateDatabaseConnectionPayload,
  DatabaseConnection,
  DatabaseConnectionConfigPayload,
  DatabaseListPayload,
  DraftDatabaseConnectionTestPayload,
  SavedDatabaseConnectionTestPayload,
  UpdateDatabaseConnectionPayload,
} from '../types'
import { DatabaseConnectionFormValues } from '../schemas'

export function toFormValues(
  connection: DatabaseConnection | null,
): DatabaseConnectionFormValues {
  if (!connection) {
    return {
      name: '',
      type: 'POSTGRESQL',
      host: '',
      port: 5432,
      databaseName: '',
      username: '',
      password: '',
      tlsEnabled: false,
      tlsVerifyCertificate: true,
      connectTimeoutSeconds: 10,
    }
  }

  const seconds = Math.min(
    60,
    Math.max(1, Math.round(connection.connectTimeoutMs / 1000)),
  )

  return {
    name: connection.name,
    type: connection.type,
    host: connection.host,
    port: connection.port,
    databaseName: connection.databaseName,
    username: connection.username,
    password: '',
    tlsEnabled: connection.tlsEnabled,
    tlsVerifyCertificate: connection.tlsVerifyCertificate,
    connectTimeoutSeconds: seconds,
  }
}

export function toConfigPayload(
  values: DatabaseConnectionFormValues,
): DatabaseConnectionConfigPayload {
  return {
    type: values.type,
    host: values.host.trim(),
    port: values.port,
    databaseName: values.databaseName.trim(),
    username: values.username.trim(),
    tlsEnabled: values.tlsEnabled,
    tlsVerifyCertificate: values.tlsEnabled ? values.tlsVerifyCertificate : true,
    connectTimeoutMs: values.connectTimeoutSeconds * 1000,
  }
}

export function toCreatePayload(
  values: DatabaseConnectionFormValues,
): CreateDatabaseConnectionPayload {
  return {
    name: values.name.trim(),
    ...toConfigPayload(values),
    password: values.password,
  }
}

export function toUpdatePayload(
  values: DatabaseConnectionFormValues,
): UpdateDatabaseConnectionPayload {
  const config = toConfigPayload(values)
  const payload: UpdateDatabaseConnectionPayload = {
    name: values.name.trim(),
    ...config,
  }
  if (values.password !== '') {
    payload.password = values.password
  }
  return payload
}

export function toDraftTestPayload(
  values: DatabaseConnectionFormValues,
): DraftDatabaseConnectionTestPayload {
  return {
    ...toConfigPayload(values),
    password: values.password,
  }
}

export function toTestOverridePayload(
  values: DatabaseConnectionFormValues,
): SavedDatabaseConnectionTestPayload {
  const config = toConfigPayload(values)
  return {
    override: {
      ...config,
      ...(values.password !== '' && { password: values.password }),
    },
  }
}

/**
 * Payload of "load databases". The password is left out when editing with an
 * empty password field (the server uses the saved one); the current database
 * name is sent so the server can log in to it first.
 */
export function toDatabaseListPayload(
  values: DatabaseConnectionFormValues,
): DatabaseListPayload {
  const { databaseName, ...config } = toConfigPayload(values)
  return {
    ...config,
    ...(databaseName !== '' && { databaseName }),
    ...(values.password !== '' && { password: values.password }),
  }
}
