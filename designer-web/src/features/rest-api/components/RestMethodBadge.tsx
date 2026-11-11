import { Badge } from '@/common/components/ui/badge'
import { cn } from '@/utils/cn'
import { REST_METHOD_VARIANT } from '../constants/rest-api.constants'
import type { RestMethod } from '../types/rest-api.types'

export function RestMethodBadge({ method, className }: { method: RestMethod; className?: string }) {
  return (
    <Badge
      variant={REST_METHOD_VARIANT[method]}
      className={cn('h-5 shrink-0 px-1.5 font-mono text-2xs font-semibold tracking-wide', className)}
    >
      {method}
    </Badge>
  )
}
