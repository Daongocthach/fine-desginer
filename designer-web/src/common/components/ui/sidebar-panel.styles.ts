import { cn } from '@/utils/cn'

/** Surface of a sidebar list row (Zalo style): rounded, light blue when selected, grey on hover, no dividers. */
export function sidebarRowClass(active: boolean) {
  return cn(
    'rounded-lg transition-colors',
    active ? 'bg-primary/10 text-foreground' : 'text-foreground hover:bg-accent/70',
  )
}
