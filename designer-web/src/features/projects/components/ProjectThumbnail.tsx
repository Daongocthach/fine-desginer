import { useState } from 'react'
import {
  BadgeCheck,
  BarChart3,
  Boxes,
  Building2,
  Clock,
  Cloud,
  Cpu,
  Factory,
  Flame,
  GitFork,
  Grid3x3,
  Layers,
  Network,
  Package,
  ShoppingCart,
  Snowflake,
  Waves,
  Wind,
  Wrench,
  Zap,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { INDUSTRIAL_PRESETS } from '../constants'
import { getProjectIcon, normalizeProjectThumbnail, resolveProjectThumbnailUrl } from '../utils/project-image.utils'

/** Decorative per-project fallback tile colours (identity data, not theme tokens). */
const THUMBNAIL_COLORS = {
  teal: { bg: '#093d3d', text: '#5eead4', border: 'rgb(17 94 89 / 0.6)' },
  violet: { bg: '#7c3aed', text: '#ffffff' },
  blue: { bg: '#2563eb', text: '#ffffff' },
  slate: { bg: '#1e293b', text: '#fbbf24', border: 'rgb(51 65 85 / 0.6)' },
  emerald: { bg: '#059669', text: '#ffffff' },
  amber: { bg: '#d97706', text: '#ffffff' },
} satisfies Record<string, ThumbnailColor>

/** Bare-icon set of the project list (matches the Stitch "Quản lý dự án" mock). */
const LIST_ICONS: ReadonlyArray<{ Icon: LucideIcon; color: string }> = [
  { Icon: Package, color: '#2563eb' },
  { Icon: BadgeCheck, color: '#16a34a' },
  { Icon: Wrench, color: '#ea580c' },
  { Icon: Clock, color: '#9333ea' },
  { Icon: Factory, color: '#db2777' },
  { Icon: BarChart3, color: '#0d9488' },
  { Icon: ShoppingCart, color: '#ca8a04' },
  { Icon: Grid3x3, color: '#57534e' },
]

/** Glyph standing in for each bundled preset image in the list (colour comes from the preset). */
const PRESET_ICONS: Record<string, LucideIcon> = {
  furnace: Flame,
  cooling: Snowflake,
  packaging: Package,
  power: Zap,
  compressor: Wind,
}

/** List badge: light tinted circle with the icon in its full colour (8-digit hex alpha). */
function IconBadge({
  Icon,
  color,
  className,
  alt,
}: {
  Icon: LucideIcon
  color: string
  className: string
  alt: string
}) {
  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-full border ${className} select-none`}
      style={{ color, backgroundColor: `${color}1a`, borderColor: `${color}26` }}
      role="img"
      aria-label={alt}
    >
      <Icon size={16} aria-hidden="true" />
    </div>
  )
}

type ThumbnailColor = { bg: string; text: string; border?: string }

interface ThumbnailFallback {
  style?: ThumbnailColor
  bordered?: boolean
  className?: string
  Icon: LucideIcon
}

interface ProjectThumbnailProps {
  src?: string | null
  alt: string
  className?: string
  presetName?: string
  /** `icon`: the fallback is a bare coloured icon instead of a filled tile. */
  appearance?: 'tile' | 'icon'
}

export function ProjectThumbnail({
  src,
  alt,
  className = 'w-12 h-12 rounded-xl',
  presetName = '',
  appearance = 'tile',
}: ProjectThumbnailProps) {
  const [failedUrl, setFailedUrl] = useState('')
  const imageUrl = resolveProjectThumbnailUrl(src)
  const chosenIcon = getProjectIcon(src)
  const failed = failedUrl === imageUrl

  const name = presetName.toLowerCase()
  const nameHash = name.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0)

  // Match the specific thumbnails shown in the UI specification
  const isPinmixer = name.includes('pinmixer') || name.includes('mixer')
  const isWaterTest = name.includes('test') || name.includes('scania_water_test')
  const isCloudWater = name.includes('scania_water_tank') && !name.includes('test') && !name.includes('...')
  const isWaterTankSchematic = name.includes('water') && (name.includes('tank') || name.includes('scania'))
  const isTrays = name.includes('tray') || name.includes('ifta') || name.includes('packaging')

  const getFallback = (): ThumbnailFallback => {
    if (isPinmixer) return { style: THUMBNAIL_COLORS.teal, bordered: true, Icon: Building2 }
    if (isWaterTest) return { style: THUMBNAIL_COLORS.violet, Icon: Network }
    if (isCloudWater) return { style: THUMBNAIL_COLORS.blue, Icon: Cloud }
    // Schematic tile follows the app theme.
    if (isWaterTankSchematic) return { className: 'bg-card text-primary border border-border', Icon: Waves }
    if (isTrays) return { style: THUMBNAIL_COLORS.slate, bordered: true, Icon: Boxes }

    // Deterministic fallback for other projects
    const palettes: ThumbnailFallback[] = [
      { style: THUMBNAIL_COLORS.teal, Icon: Factory },
      { style: THUMBNAIL_COLORS.blue, Icon: Cloud },
      { style: THUMBNAIL_COLORS.violet, Icon: GitFork },
      { style: THUMBNAIL_COLORS.emerald, Icon: Cpu },
      { style: THUMBNAIL_COLORS.amber, Icon: Layers },
    ]
    return palettes[nameHash % palettes.length]
  }

  if (appearance === 'icon') {
    if (chosenIcon) return <IconBadge Icon={chosenIcon.Icon} color={chosenIcon.color} className={className} alt={alt} />
    const normalized = normalizeProjectThumbnail(src)
    const preset = INDUSTRIAL_PRESETS.find((item) => item.thumb === normalized)
    const PresetIcon = preset && PRESET_ICONS[preset.id]
    if (preset && PresetIcon)
      return <IconBadge Icon={PresetIcon} color={preset.color} className={className} alt={alt} />
    if (!imageUrl || failed) {
      const { Icon, color } = LIST_ICONS[nameHash % LIST_ICONS.length]
      return <IconBadge Icon={Icon} color={color} className={className} alt={alt} />
    }
  }

  if (chosenIcon) {
    const { Icon: ChosenIcon, color } = chosenIcon
    return (
      <div
        className={`flex shrink-0 items-center justify-center ${className} select-none`}
        // Soft tint of the icon colour behind it.
        style={{ color, backgroundColor: `${color}1a` }}
        role="img"
        aria-label={alt}
      >
        <ChosenIcon size={22} aria-hidden="true" />
      </div>
    )
  }

  if (!imageUrl || failed) {
    const { style, bordered, className: fallbackClassName = '', Icon } = getFallback()
    return (
      <div
        className={`flex shrink-0 items-center justify-center ${fallbackClassName} ${bordered ? 'border' : ''} ${className} overflow-hidden select-none`}
        style={style && { backgroundColor: style.bg, color: style.text, borderColor: style.border }}
        role="img"
        aria-label={alt}
      >
        <Icon size={22} className="opacity-90 drop-shadow-xs" aria-hidden="true" />
      </div>
    )
  }

  return (
    <div className={`relative shrink-0 overflow-hidden ${className}`}>
      <img
        src={imageUrl}
        alt={alt}
        onError={() => setFailedUrl(imageUrl)}
        className="w-full h-full object-cover"
        loading="lazy"
      />
    </div>
  )
}
