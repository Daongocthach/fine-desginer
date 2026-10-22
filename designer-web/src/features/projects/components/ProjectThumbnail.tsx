import { useState } from 'react'
import { Boxes, Building2, Cloud, Cpu, Factory, GitFork, Layers, Network, Waves } from 'lucide-react'
import { resolveProjectThumbnailUrl } from '../utils/project-image.utils'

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

  const getFallback = () => {
    if (isPinmixer) {
      return {
        bg: 'bg-[#093d3d] text-teal-300 border border-teal-800/60',
        Icon: Building2,
      }
    }
    if (isWaterTest) {
      return {
        bg: 'bg-[#7c3aed] text-white',
        Icon: Network,
      }
    }
    if (isCloudWater) {
      return {
        bg: 'bg-blue-600 text-white',
        Icon: Cloud,
      }
    }
    if (isWaterTankSchematic) {
      return {
        bg: 'bg-white text-blue-600 border border-slate-200/90 dark:bg-slate-900 dark:border-slate-800 dark:text-cyan-400',
        Icon: Waves,
      }
    }
    if (isTrays) {
      return {
        bg: 'bg-slate-800 text-amber-400 border border-slate-700/60',
        Icon: Boxes,
      }
    }

    // Deterministic fallback for other projects
    const charCode = name.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0)
    const palettes = [
      { bg: 'bg-[#093d3d] text-teal-300', Icon: Factory },
      { bg: 'bg-blue-600 text-white', Icon: Cloud },
      { bg: 'bg-[#7c3aed] text-white', Icon: GitFork },
      { bg: 'bg-emerald-600 text-white', Icon: Cpu },
      { bg: 'bg-amber-600 text-white', Icon: Layers },
    ]
    return palettes[charCode % palettes.length]
  }

  if (!imageUrl || failed) {
    const { bg, Icon } = getFallback()
    return (
      <div
        className={`flex shrink-0 items-center justify-center ${bg} ${className} shadow-2xs overflow-hidden select-none`}
        title={alt}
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
