import i18n from '@/i18n/config'
import { httpStream } from '@/services/api'
import type { ProjectPresenceUser } from '../types'
import { getPresenceClientId } from '../utils/presence-client.utils'

interface PresenceEvent {
  users: ProjectPresenceUser[]
}

/**
 * Streams who has the project open (server-sent events) until `signal` aborts
 * or the server closes the stream.
 */
export async function subscribeProjectPresence(
  projectId: string,
  onPresence: (users: ProjectPresenceUser[]) => void,
  signal: AbortSignal,
) {
  const response = await httpStream(`/projects/${projectId}/members/presence`, {
    headers: { Accept: 'text/event-stream', 'X-Presence-Client-ID': getPresenceClientId() },
    signal,
  })
  if (!response.body) throw new Error(i18n.t('errors.streamUnsupported'))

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
      onPresence((JSON.parse(data) as PresenceEvent).users)
    }
  }
}
