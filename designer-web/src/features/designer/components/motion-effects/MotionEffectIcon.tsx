import { Eye, Fan, MoveHorizontal, MoveVertical, RotateCw, Scaling, Siren, type LucideProps } from 'lucide-react'
import type { MotionEffectKind } from '../../utils/motion-effects.utils'

const ICONS: Record<MotionEffectKind, typeof Eye> = {
  blink: Siren,
  spin: Fan,
  rotate: RotateCw,
  moveX: MoveHorizontal,
  moveY: MoveVertical,
  scale: Scaling,
  opacity: Eye,
}

/** Icon of a motion effect kind (cards and the "add effect" menu). */
export function MotionEffectIcon({ kind, ...props }: { kind: MotionEffectKind } & LucideProps) {
  const Icon = ICONS[kind]
  return <Icon aria-hidden="true" {...props} />
}
