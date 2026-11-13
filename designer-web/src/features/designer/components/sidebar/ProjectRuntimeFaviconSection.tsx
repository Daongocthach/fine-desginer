import { useRef, useState } from 'react'
import { ImagePlus, RotateCcw } from 'lucide-react'
import { useController, type Control } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { toast } from '@/common/components/ui/sonner'
import { PROJECT_FAVICON_TYPES, PROJECT_IMAGE_MAX_BYTES } from '@/features/projects/constants'
import type { ProjectSettingsFormValues } from '@/features/projects/schemas'
import { uploadProjectFavicon } from '@/features/projects/services'
import { getErrorMessage, resolveApiAssetUrl } from '@/services/api'

/** FinePro logo bundled in the Runtime template (same file as the designer's favicon). */
const DEFAULT_FAVICON = '/favicon.png'

/**
 * Browser-tab icon of the project's runtime. The picked image is uploaded at
 * once and saved with the other settings; empty keeps the FinePro logo.
 */
export function ProjectRuntimeFaviconSection({
  projectId,
  control,
}: {
  projectId: string
  control: Control<ProjectSettingsFormValues>
}) {
  const { t } = useTranslation()
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const { field } = useController({ control, name: 'runtimeFaviconUrl' })
  const preview = field.value ? resolveApiAssetUrl(field.value) : DEFAULT_FAVICON

  const upload = async (file: File | undefined) => {
    if (!file) return
    if (!(PROJECT_FAVICON_TYPES as readonly string[]).includes(file.type)) {
      toast.error(t('designer.projectSettings.faviconTypeError'))
      return
    }
    if (file.size > PROJECT_IMAGE_MAX_BYTES) {
      toast.error(t('projects.createModal.imageSizeError'))
      return
    }
    setUploading(true)
    try {
      const { url } = await uploadProjectFavicon(projectId, file)
      field.onChange(url)
    } catch (error) {
      toast.error(getErrorMessage(error, t('designer.projectSettings.faviconUploadFailed')))
    } finally {
      setUploading(false)
    }
  }

  return (
    <section aria-labelledby="project-favicon-title" className="space-y-3 border-t border-border pt-4">
      <h3 id="project-favicon-title" className="text-xs font-semibold">
        {t('designer.projectSettings.faviconSection')}
      </h3>
      <div className="flex items-center gap-3">
        <div className="flex size-12 shrink-0 items-center justify-center rounded-md border border-border bg-muted/40 p-1.5">
          <img src={preview} alt={t('designer.projectSettings.faviconAlt')} className="size-full object-contain" />
        </div>
        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="text-xs text-muted-foreground">
            {field.value ? t('designer.projectSettings.faviconCustom') : t('designer.projectSettings.faviconDefault')}
          </p>
          <div className="flex flex-wrap gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
            >
              <ImagePlus className="size-3.5" />
              {uploading ? t('designer.projectSettings.faviconUploading') : t('designer.projectSettings.faviconUpload')}
            </Button>
            {field.value && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 text-xs"
                disabled={uploading}
                onClick={() => field.onChange('')}
              >
                <RotateCcw className="size-3.5" />
                {t('designer.projectSettings.faviconReset')}
              </Button>
            )}
          </div>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{t('designer.projectSettings.faviconHint')}</p>
      <input
        ref={inputRef}
        type="file"
        accept={PROJECT_FAVICON_TYPES.join(',')}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          void upload(event.target.files?.[0])
          event.target.value = ''
        }}
      />
    </section>
  )
}
