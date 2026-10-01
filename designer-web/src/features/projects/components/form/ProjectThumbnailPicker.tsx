import { useRef, useState } from 'react'
import { ImagePlus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { FormField } from '@/common/components/ui/form-field'
import { resolveApiAssetUrl } from '@/services/api'
import { cn } from '@/utils/cn'
import { INDUSTRIAL_PRESETS, PROJECT_IMAGE_TYPES } from '../../constants'
import type { ProjectImageSelection } from '../../hooks/useProjectImageSelection'

interface ProjectThumbnailPickerProps {
  /** Selected preset or uploaded thumbnail URL. */
  value: string
  onChange: (thumbnailUrl: string) => void
  image: ProjectImageSelection
}

/** Upload tile (click or drop an image) followed by the stock equipment presets. */
export function ProjectThumbnailPicker({ value, onChange, image }: ProjectThumbnailPickerProps) {
  const { t } = useTranslation()
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const uploadedPreview = image.previewUrl || (value.startsWith('/uploads/') ? resolveApiAssetUrl(value) : '')

  return (
    <FormField
      label={t('projects.createModal.imageLabel')}
      hint={t('projects.createModal.imageUploadHint')}
      error={image.errorKey ? t(image.errorKey) : undefined}
    >
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragEnter={(event) => {
            event.preventDefault()
            setDragging(true)
          }}
          onDragOver={(event) => event.preventDefault()}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault()
            setDragging(false)
            image.select(event.dataTransfer.files[0])
          }}
          className={cn(
            'relative flex aspect-square cursor-pointer items-center justify-center overflow-hidden rounded-xl border-2 border-dashed transition-all',
            dragging
              ? 'border-blue-500 bg-blue-50 dark:bg-blue-500/15'
              : image.file
                ? 'border-blue-500 ring-2 ring-blue-500/30'
                : 'border-slate-300 bg-slate-50 hover:border-blue-500 hover:bg-blue-50/50 dark:border-slate-600 dark:bg-slate-900/60 dark:hover:bg-blue-500/10',
          )}
          title={t('projects.createModal.imageUploadTitle')}
          aria-label={t('projects.createModal.imageUploadTitle')}
        >
          {uploadedPreview ? (
            <>
              <img
                src={uploadedPreview}
                alt={t('projects.createModal.selectedImageAlt')}
                className="h-full w-full object-cover"
              />
              <span className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition-opacity hover:opacity-100">
                <ImagePlus size={21} className="text-white" />
              </span>
            </>
          ) : (
            <ImagePlus size={24} className="text-slate-400" />
          )}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept={PROJECT_IMAGE_TYPES.join(',')}
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => {
            image.select(event.target.files?.[0])
            event.target.value = ''
          }}
        />
        {INDUSTRIAL_PRESETS.map((preset) => {
          const presetName = t(`projects.createModal.presets.${preset.id}`, { defaultValue: preset.name })
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                image.clear()
                onChange(preset.thumb)
              }}
              aria-pressed={value === preset.thumb && !image.file}
              className={cn(
                'relative rounded-xl overflow-hidden aspect-square border-2 transition-all group cursor-pointer',
                value === preset.thumb
                  ? 'border-blue-500 ring-2 ring-blue-500/30 scale-105'
                  : 'border-slate-200 hover:border-slate-400 dark:border-slate-800 dark:hover:border-slate-600 opacity-80 hover:opacity-100',
              )}
              title={presetName}
            >
              <img src={preset.thumb} alt={presetName} className="w-full h-full object-cover" />
            </button>
          )
        })}
      </div>
    </FormField>
  )
}
