import { useState } from 'react'
import { Factory } from 'lucide-react'
import { resolveApiAssetUrl } from '../../api/http-client'

interface ProjectThumbnailProps {
  src?: string | null
  alt: string
  className?: string
  presetName?: string
}

export default function ProjectThumbnail({
  src,
  alt,
  className = 'w-12 h-12 rounded-xl',
  presetName = '',
}: ProjectThumbnailProps) {
  const [failedUrl, setFailedUrl] = useState('')
  const imageUrl = resolveApiAssetUrl(src)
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
    ? 'from-orange-950/80 via-amber-950/60 to-slate-900 border-amber-800/40 text-amber-500'
    : isBoiler
      ? 'from-sky-950/80 via-cyan-950/60 to-slate-900 border-sky-800/40 text-sky-400'
      : isCooling
        ? 'from-teal-950/80 via-emerald-950/60 to-slate-900 border-teal-800/40 text-teal-400'
        : isPackaging
          ? 'from-purple-950/80 via-indigo-950/60 to-slate-900 border-purple-800/40 text-purple-400'
          : isWater
            ? 'from-cyan-950/80 via-blue-950/60 to-slate-900 border-cyan-800/40 text-cyan-400'
            : isPower
              ? 'from-amber-950/80 via-yellow-950/60 to-slate-900 border-amber-800/40 text-amber-400'
              : isCompressor
                ? 'from-blue-950/80 via-slate-900 to-slate-950 border-blue-800/40 text-blue-400'
                : 'from-slate-800 to-slate-900 border-slate-700/60 text-slate-400'

  if (!imageUrl || failed) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center bg-gradient-to-br border ${fallbackBg} ${className} shadow-sm overflow-hidden`}
        title={alt}
      >
        <Factory size={Math.min(22, 24)} className="opacity-80 drop-shadow" />
      </div>
    )
  }

  return (
    <div className={`relative shrink-0 overflow-hidden border border-slate-800 bg-[#09101d] ${className}`}>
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
