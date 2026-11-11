import { Plus, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { MAX_SCREEN_CONTAINER_PAGES } from '@/features/widgets/utils/screen-container.utils'
import { PropRow } from '../InspectorControls'
import { ScreenTargetSelect } from '../ScreenTargetSelect'

/** A page as stored in `config.pages`; kept as is, so tag maps survive edits. */
export type ScreenContainerPageDraft = Record<string, unknown>

interface ScreenContainerPagesEditorProps {
  pages: ScreenContainerPageDraft[]
  /** The screen being edited, which no page can show. */
  screenId?: string
  projectId?: string
  onChange: (pages: ScreenContainerPageDraft[]) => void
}

const text = (page: ScreenContainerPageDraft, key: string) => (typeof page[key] === 'string' ? page[key] : '')

/** Value of each page compared without case and spaces, to flag duplicates. */
function duplicateValues(pages: ScreenContainerPageDraft[]): Set<number> {
  const seen = new Map<string, number>()
  const duplicates = new Set<number>()
  pages.forEach((page, index) => {
    const key = text(page, 'value').trim().toLowerCase()
    if (!key) return
    const first = seen.get(key)
    if (first === undefined) seen.set(key, index)
    else duplicates.add(index)
  })
  return duplicates
}

/** Pages of a screen container: value, shown screen and label; add and remove. */
export function ScreenContainerPagesEditor({ pages, screenId, projectId, onChange }: ScreenContainerPagesEditorProps) {
  const { t } = useTranslation()
  const duplicates = duplicateValues(pages)
  const update = (index: number, patch: ScreenContainerPageDraft) =>
    onChange(pages.map((page, position) => (position === index ? { ...page, ...patch } : page)))

  return (
    <div className="space-y-1.5">
      {pages.length === 0 && <p className="text-2xs text-muted-foreground">{t('designer.screenContainer.noPages')}</p>}
      {pages.map((page, index) => {
        const name = text(page, 'value') || String(index + 1)
        const duplicate = duplicates.has(index)
        return (
          <div key={index} className="space-y-1 rounded-md border border-border/60 p-1.5">
            <div className="flex items-end gap-1">
              <div className="min-w-0 flex-1">
                <PropRow label={t('designer.screenContainer.value')}>
                  <Input
                    aria-label={t('designer.screenContainer.valueOf', { index: index + 1 })}
                    aria-invalid={duplicate || undefined}
                    value={text(page, 'value')}
                    placeholder="true / 0 / 2"
                    onChange={(event) => update(index, { value: event.target.value })}
                    className="h-7 px-2 font-mono text-xs"
                  />
                </PropRow>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className="mb-0.5 h-6 w-6 hover:text-destructive"
                aria-label={t('designer.screenContainer.removeOf', { name })}
                onClick={() => onChange(pages.filter((_, position) => position !== index))}
              >
                <Trash2 size={12} />
              </Button>
            </div>
            {duplicate && (
              <p role="alert" className="text-2xs text-destructive">
                {t('designer.screenContainer.duplicateValue')}
              </p>
            )}
            <ScreenTargetSelect
              label={t('designer.screenContainer.screen')}
              value={text(page, 'screenId') || undefined}
              excludeScreenId={screenId}
              projectId={projectId}
              onChange={(next) => update(index, { screenId: next })}
            />
            <PropRow label={t('designer.screenContainer.label')}>
              <Input
                aria-label={t('designer.screenContainer.labelOf', { index: index + 1 })}
                value={text(page, 'label')}
                onChange={(event) => update(index, { label: event.target.value })}
                className="h-7 px-2 text-xs"
              />
            </PropRow>
          </div>
        )
      })}
      <Button
        type="button"
        variant="ghost"
        size="xs"
        className="h-7 gap-1 px-1.5 text-2xs text-primary hover:text-primary"
        disabled={pages.length >= MAX_SCREEN_CONTAINER_PAGES}
        onClick={() => onChange([...pages, { value: String(pages.length + 1), screenId: undefined }])}
      >
        <Plus size={12} /> {t('designer.screenContainer.add')}
      </Button>
    </div>
  )
}
