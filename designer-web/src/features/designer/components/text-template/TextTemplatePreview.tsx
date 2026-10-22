import { useTranslation } from 'react-i18next'
import type { TextTemplateResolution } from '@/features/widgets/types'
import { cn } from '@/utils/cn'

interface TextTemplatePreviewProps {
  resolution: TextTemplateResolution
  id?: string
}

/**
 * Read-only result of the template with the real designer/simulator values,
 * the same resolver as the widget. Missing readings are labelled, never faked.
 */
export function TextTemplatePreview({ resolution, id }: TextTemplatePreviewProps) {
  const { t } = useTranslation()
  const { status, boundAliases, missingAliases } = resolution
  const label =
    status === 'none'
      ? t('designer.textTemplate.noData')
      : status === 'partial'
        ? t('designer.textTemplate.partialData', { missing: missingAliases.length, total: boundAliases.length })
        : null
  return (
    <div id={id} className="flex min-w-0 flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          {t('designer.textTemplate.preview')}
        </span>
        {label && (
          <span
            className={cn(
              'rounded-md px-1.5 py-0.5 text-[10px] font-medium',
              status === 'none'
                ? 'bg-muted text-muted-foreground'
                : 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
            )}
          >
            {label}
          </span>
        )}
      </div>
      <div
        data-testid="text-template-preview"
        className="min-h-8 whitespace-pre-wrap break-words rounded-lg border border-dashed border-border bg-muted/40 px-2.5 py-1.5 text-xs text-foreground [overflow-wrap:anywhere]"
      >
        {resolution.text || '\u00a0'}
      </div>
    </div>
  )
}
