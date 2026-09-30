import { httpStream } from './http-client'
import { getPresenceClientId } from '@/features/designer/presence-client'

export interface ProjectPresenceUser {
  presenceId: string
  id: string
  username: string
  displayName: string | null
}

interface PresenceEvent {
  users: ProjectPresenceUser[]
}

export const projectPresenceApi = {
  async subscribe(projectId: string, onPresence: (users: ProjectPresenceUser[]) => void, signal: AbortSignal) {
    const response = await httpStream(`/projects/${projectId}/members/presence`, {
      headers: {
        Accept: 'text/event-stream',
        'X-Presence-Client-ID': getPresenceClientId(),
      },
      signal,
    })
    if (!response.body) throw new Error('Trình duyệt không hỗ trợ realtime stream')

    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''

    while (!signal.aborted) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n')
      const frames = buffer.split('\n\n')
      buffer = frames.pop() ?? ''

      for (const frame of frames) {
        const event = frame.match(/^event:\s*(.+)$/m)?.[1]
        const data = frame
          .split('\n')
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).trimStart())
          .join('\n')
        if (event !== 'presence' || !data) continue
        const payload = JSON.parse(data) as PresenceEvent
        onPresence(payload.users)
      }
    }
  },
}
