import { useState } from 'react'
import { Factory } from 'lucide-react'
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

  // Fallback gradient based on name
  const isFurnace = presetName.toLowerCase().includes('furnace')
  const isBoiler = presetName.toLowerCase().includes('boiler')
  const isCooling = presetName.toLowerCase().includes('cooling')
  const isPackaging = presetName.toLowerCase().includes('packaging')
  const isWater = presetName.toLowerCase().includes('water')
  const isPower = presetName.toLowerCase().includes('power')
  const isCompressor = presetName.toLowerCase().includes('compressor')

  const fallbackBg = isFurnace
    ? 'from-orange-950/80 via-amber-950/60 to-slate-900 text-amber-500'
    : isBoiler
      ? 'from-sky-950/80 via-cyan-950/60 to-slate-900 text-sky-400'
      : isCooling
        ? 'from-teal-950/80 via-emerald-950/60 to-slate-900 text-teal-400'
        : isPackaging
          ? 'from-purple-950/80 via-indigo-950/60 to-slate-900 text-purple-400'
          : isWater
            ? 'from-cyan-950/80 via-blue-950/60 to-slate-900 text-cyan-400'
            : isPower
              ? 'from-amber-950/80 via-yellow-950/60 to-slate-900 text-amber-400'
              : isCompressor
                ? 'from-blue-950/80 via-slate-900 to-slate-950 text-blue-400'
                : 'from-slate-800 to-slate-900 text-slate-400'

  if (!imageUrl || failed) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center bg-gradient-to-br ${fallbackBg} ${className} shadow-sm overflow-hidden`}
        title={alt}
      >
        <Factory size={22} className="opacity-80 drop-shadow" aria-hidden="true" />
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
