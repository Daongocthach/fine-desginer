import { HMI_COLORS } from '@/features/widgets/constants/hmi-colors.constants'
import type { WidgetConfig } from '@/features/widgets/types'

export interface StylePreset {
  id: string
  /** Key under `designer.inspector.fields`. */
  labelKey: string
  patch: WidgetConfig
}

const WHITE = '#ffffff'

export const BUTTON_STYLE_PRESETS: readonly StylePreset[] = [
  {
    id: 'primary',
    labelKey: 'presetPrimary',
    patch: { variant: 'primary', background: HMI_COLORS.accent, textColor: WHITE, borderColor: 'transparent' },
  },
  {
    id: 'secondary',
    labelKey: 'presetSecondary',
    patch: { variant: 'secondary', background: '#1e293b', textColor: WHITE, borderColor: '#475569' },
  },
  {
    id: 'outline',
    labelKey: 'presetOutline',
    patch: {
      variant: 'secondary',
      background: 'transparent',
      textColor: HMI_COLORS.accent,
      borderColor: HMI_COLORS.accent,
    },
  },
  {
    id: 'danger',
    labelKey: 'presetDanger',
    patch: { variant: 'primary', background: HMI_COLORS.bad, textColor: WHITE, borderColor: 'transparent' },
  },
]

export const TEXT_STYLE_PRESETS: readonly StylePreset[] = [
  { id: 'heading', labelKey: 'presetHeading', patch: { fontSize: 24, fontWeight: 700 } },
  { id: 'body', labelKey: 'presetBody', patch: { fontSize: 16, fontWeight: 400 } },
  { id: 'caption', labelKey: 'presetCaption', patch: { fontSize: 12, fontWeight: 400, color: '#64748b' } },
]
