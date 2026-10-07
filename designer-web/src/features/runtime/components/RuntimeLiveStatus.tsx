import type { ComponentProps } from 'react'
import { LiveDataStatusBadge } from '@/features/widgets/components/LiveDataStatusBadge'

/**
 * Health of the live tag values in the runtime, in the top-left corner so it
 * never covers the session bar (top-right).
 */
export function RuntimeLiveStatus(props: ComponentProps<typeof LiveDataStatusBadge>) {
  return (
    <div className="fixed left-2 top-2 z-50">
      <LiveDataStatusBadge {...props} />
    </div>
  )
}
