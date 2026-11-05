import type { ProjectStatusType } from '@/features/projects/types'

export interface RuntimeProjectState {
  id: string
  name: string
  status: ProjectStatusType
  publishedAt: string | null
  activePublicationId: string | null
}

// Runtime SQLite database management per project

export interface RuntimeTableInfo {
  name: string
  rowCount: number
}

export interface RuntimeBackupInfo {
  fileName: string
  sizeBytes: number
  createdAt: string
}

export interface RuntimeDatabaseInfo {
  exists: boolean
  fileName: string
  sizeBytes: number
  walSizeBytes: number
  schemaVersion: number
  createdAt: string | null
  tables: RuntimeTableInfo[]
  backups: RuntimeBackupInfo[]
}

export interface RuntimeTableData {
  columns: string[]
  rows: unknown[][]
  total: number
}
