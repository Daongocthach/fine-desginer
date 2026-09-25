export type ScreenType = 'PAGE' | 'POPUP'
export type ScreenStatus = 'ACTIVE' | 'WARNING' | 'OFFLINE'
export type ViewMode = 'flat' | 'grid'
export type TableViewMode = 'table' | 'grid'

export interface ScreenConfig {
  folder?: string
  status?: ScreenStatus
  showInNavigation?: boolean
  requireAuth?: boolean
  customId?: string
  createdBy?: string
  lastUpdatedBy?: string
  resolutionName?: string
  thumbnailUrl?: string
}

export interface Screen {
  id: string
  projectId: string
  name: string
  description?: string | null
  type: ScreenType | string
  width: number
  height: number
  isStartup: boolean
  background?: string | null
  config?: ScreenConfig
  designVersion: number
  createdAt: string
  updatedAt: string
}

export interface ScreenPayload {
  projectId: string
  name: string
  description?: string
  type?: string
  width?: number
  height?: number
  isStartup?: boolean
  background?: string
  config?: ScreenConfig
}
