import { api } from '@/services/api'
import type { SavedScreenDesign, SaveScreenDesignPayload, Screen, ScreenPayload } from '../types'

export function listProjectScreens(projectId: string, signal?: AbortSignal) {
  return api.get<Screen[]>(`/projects/${projectId}/screens`, { signal })
}

export function getScreen(id: string, signal?: AbortSignal) {
  return api.get<Screen>(`/screens/${id}`, { signal })
}

export function createScreen(payload: ScreenPayload) {
  return api.post<Screen>('/screens', payload)
}

/** `projectId` is fixed at creation; the server's UpdateScreenDto rejects it. */
export function updateScreen(id: string, payload: Partial<ScreenPayload>) {
  const body = { ...payload }
  delete body.projectId
  return api.patch<Screen>(`/screens/${id}`, body)
}

/** Saves the whole screen document (screen, widgets, bindings and actions) at once. */
export function saveScreenDesign(id: string, payload: SaveScreenDesignPayload) {
  return api.put<SavedScreenDesign>(`/screens/${id}/design`, payload)
}

export function uploadScreenImage(id: string, image: File) {
  const body = new FormData()
  body.append('image', image)
  return api.post<{ url: string }>(`/screens/${id}/assets/images`, body)
}

/** Video of a VIDEO widget (MP4/WebM, at most 50 MB); stored as uploaded. */
export function uploadScreenVideo(id: string, video: File) {
  const body = new FormData()
  body.append('video', video)
  return api.post<{ url: string }>(`/screens/${id}/assets/videos`, body)
}

export function deleteScreen(id: string) {
  return api.delete<Screen>(`/screens/${id}`)
}
