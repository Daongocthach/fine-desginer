export interface Project {
  id: string
  name: string
  description: string | null
  ownerId: string
  status: string
  createdAt: string
  updatedAt: string
  owner?: { id: string; displayName: string | null; email: string }
  _count?: { members: number; gateways: number; screens: number }
}

export interface ProjectPayload {
  name: string
  description?: string
}
