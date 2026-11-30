import { useMemo, useRef, useState } from 'react'
import { ImagePlus, Search } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { FormField } from '@/common/components/ui/form-field'
import { Input } from '@/common/components/ui/input'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'
import { PROJECT_ICON_PREFIX, PROJECT_ICONS, PROJECT_IMAGE_TYPES } from '../../constants'
import type { ProjectImageSelection } from '../../hooks/useProjectImageSelection'
import { getProjectIcon, normalizeSearchText, resolveProjectThumbnailUrl } from '../../utils/project-image.utils'

interface ProjectIconPickerProps {
  /** `icon:<id>`, or the URL of an uploaded / preset image. */
  value: string
  onChange: (thumbnailUrl: string) => void
  image: ProjectImageSelection
}

/** Preview tile (click to upload an image instead) + icon search + icon grid. */
export function ProjectIconPicker({ value, onChange, image }: ProjectIconPickerProps) {
  const { t } = useTranslation()
  const inputRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const selectedIcon = image.file ? undefined : getProjectIcon(value)
  const imagePreview = image.previewUrl || (selectedIcon ? '' : (resolveProjectThumbnailUrl(value) ?? ''))

  const icons = useMemo(() => {
    const words = normalizeSearchText(query)
    if (!words) return PROJECT_ICONS
    return PROJECT_ICONS.filter((icon) => normalizeSearchText(`${icon.id} ${icon.keywords}`).includes(words))
  }, [query])

  const PreviewIcon = selectedIcon?.Icon

  return (
    <FormField label={t('projects.createModal.iconLabel')} error={image.errorKey ? t(image.errorKey) : undefined}>
      <div className="flex items-center gap-3">
        <SimpleTooltip content={t('projects.createModal.imageUploadTitle')}>
          <Button
            type="button"
            variant="ghost"
            onClick={() => inputRef.current?.click()}
            aria-label={t('projects.createModal.imageUploadTitle')}
            className="group relative size-11 shrink-0 overflow-hidden rounded-lg border border-primary/30 bg-primary/10 p-0 text-primary hover:border-primary hover:bg-primary/10 hover:text-primary active:scale-100"
          >
            {imagePreview ? (
              <img
                src={imagePreview}
                alt={t('projects.createModal.selectedImageAlt')}
                className="size-full object-cover"
              />
            ) : PreviewIcon ? (
              <PreviewIcon size={22} aria-hidden="true" />
            ) : null}
            <span className="absolute inset-0 flex items-center justify-center bg-foreground/50 text-background opacity-0 transition-opacity group-hover:opacity-100">
              <ImagePlus size={18} aria-hidden="true" />
            </span>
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
        <Input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('projects.createModal.iconSearchPlaceholder')}
          aria-label={t('projects.createModal.iconSearchPlaceholder')}
          startIcon={<Search size={16} />}
          containerClassName="flex-1"
          className="h-11"
        />
      </div>

      <div className="mt-2 rounded-xl border border-border bg-muted/40 p-3">
        {icons.length ? (
          <div
            role="radiogroup"
            aria-label={t('projects.createModal.iconLabel')}
            className="grid grid-cols-6 gap-1.5 sm:grid-cols-8"
          >
            {icons.map(({ id, Icon }) => {
              const iconValue = `${PROJECT_ICON_PREFIX}${id}`
              const selected = selectedIcon?.id === id
              return (
                <Button
                  key={id}
                  type="button"
                  variant="ghost"
                  role="radio"
                  aria-checked={selected}
                  aria-label={id}
                  onClick={() => {
                    image.clear()
                    onChange(iconValue)
                  }}
                  className={cn(
                    'h-11 w-full rounded-lg border p-0 text-foreground/80 active:scale-100 [&_svg]:size-5',
                    selected
                      ? 'border-primary bg-primary/10 text-primary hover:bg-primary/10 hover:text-primary'
                      : 'border-transparent hover:bg-background hover:text-foreground',
                  )}
                >
                  <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                </Button>
              )
            })}
          </div>
        ) : (
          <p className="py-6 text-center text-sm text-muted-foreground">{t('projects.createModal.iconEmpty')}</p>
        )}
      </div>
    </FormField>
  )
}
