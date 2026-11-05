import { useState } from 'react'
import { Boxes, Building2, Cloud, Cpu, Factory, GitFork, Layers, Network, Waves } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { resolveProjectThumbnailUrl } from '../utils/project-image.utils'

/** Decorative per-project fallback tile colours (identity data, not theme tokens). */
const THUMBNAIL_COLORS = {
  teal: { bg: '#093d3d', text: '#5eead4', border: 'rgb(17 94 89 / 0.6)' },
  violet: { bg: '#7c3aed', text: '#ffffff' },
  blue: { bg: '#2563eb', text: '#ffffff' },
  slate: { bg: '#1e293b', text: '#fbbf24', border: 'rgb(51 65 85 / 0.6)' },
  emerald: { bg: '#059669', text: '#ffffff' },
  amber: { bg: '#d97706', text: '#ffffff' },
} satisfies Record<string, { bg: string; text: string; border?: string }>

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
}

export function ProjectThumbnail({
  src,
  alt,
  className = 'w-12 h-12 rounded-xl',
  presetName = '',
}: ProjectThumbnailProps) {
  const [failedUrl, setFailedUrl] = useState('')
  const imageUrl = resolveProjectThumbnailUrl(src)
  const failed = failedUrl === imageUrl

  const name = presetName.toLowerCase()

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
    const charCode = name.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0)
    const palettes: ThumbnailFallback[] = [
      { style: THUMBNAIL_COLORS.teal, Icon: Factory },
      { style: THUMBNAIL_COLORS.blue, Icon: Cloud },
      { style: THUMBNAIL_COLORS.violet, Icon: GitFork },
      { style: THUMBNAIL_COLORS.emerald, Icon: Cpu },
      { style: THUMBNAIL_COLORS.amber, Icon: Layers },
    ]
    return palettes[charCode % palettes.length]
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
