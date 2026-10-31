import { useRef, useState } from 'react'
import { ImagePlus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { FormField } from '@/common/components/ui/form-field'
import { resolveApiAssetUrl } from '@/services/api'
import { Button } from '@/common/components/ui/button'
import { Toggle } from '@/common/components/ui/toggle'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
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
        <SimpleTooltip content={t('projects.createModal.imageUploadTitle')}>
          <Button
            type="button"
            variant="ghost"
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
              'relative flex h-auto aspect-square cursor-pointer items-center justify-center overflow-hidden rounded-lg border-2 border-dashed p-0 transition-all hover:bg-transparent active:scale-100',
              dragging
                ? 'border-primary bg-primary/10'
                : image.file
                  ? 'border-primary ring-2 ring-primary/30'
                  : 'border-border bg-muted/50 hover:border-primary hover:bg-primary/5',
            )}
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
                  <ImagePlus size={21} className="text-primary-foreground" />
                </span>
              </>
            ) : (
              <ImagePlus size={24} className="text-muted-foreground" />
            )}
          </Button>
        </SimpleTooltip>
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
            <SimpleTooltip key={preset.id} content={presetName}>
              <Toggle
                type="button"
                pressed={value === preset.thumb && !image.file}
                onPressedChange={() => {
                  image.clear()
                  onChange(preset.thumb)
                }}
                className={cn(
                  'relative h-auto min-w-0 rounded-lg overflow-hidden aspect-square border-2 p-0 transition-all group cursor-pointer hover:bg-transparent data-[state=on]:bg-transparent',
                  value === preset.thumb
                    ? 'border-primary ring-2 ring-primary/30 scale-105'
                    : 'border-border hover:border-muted-foreground/50 opacity-80 hover:opacity-100',
                )}
              >
                <img src={preset.thumb} alt={presetName} className="w-full h-full object-cover" />
              </Toggle>
            </SimpleTooltip>
          )
        })}
      </div>
    </FormField>
  )
}
