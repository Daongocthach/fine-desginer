import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown, ChevronUp, Plus, X } from 'lucide-react'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/common/components/ui/collapsible'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { useTagValues } from '@/features/tags/hooks'
import { formatVariableValue } from '@/features/variables/utils/variable.utils'
import { storage, STORAGE_KEYS } from '@/utils/storage'
import { TagManagerDialog } from '../TagManagerDialog'
import { cn } from '@/utils/cn'

type WatchedTag = { id: string; name: string; unit?: string | null }

/** Fixed-height live watch list; mounted with a project key to keep projects isolated. */
export function TagWatchPanel({ projectId }: { projectId: string }) {
  const { t } = useTranslation()
  const [collapsed, setCollapsed] = useState(() => storage.get(STORAGE_KEYS.tagWatchCollapsed(projectId)) === 'true')
  const setPanelCollapsed = (next: boolean) => {
    setCollapsed(next)
    storage.set(STORAGE_KEYS.tagWatchCollapsed(projectId), String(next))
  }
  const [tags, setTags] = useState<WatchedTag[]>(() => {
    try {
      const raw: unknown = JSON.parse(storage.get(STORAGE_KEYS.watchedTags(projectId)) ?? '[]')
      return Array.isArray(raw)
        ? raw.filter((item): item is WatchedTag =>
            Boolean(
              item &&
              typeof item.id === 'string' &&
              typeof item.name === 'string' &&
              (item.unit == null || typeof item.unit === 'string'),
            ),
          )
        : []
    } catch {
      return []
    }
  })
  const [open, setOpen] = useState(false)
  const [replacingId, setReplacingId] = useState<string | null>(null)
  const tagIds = useMemo(() => tags.map((tag) => tag.id), [tags])
  const values = useTagValues(projectId, { mode: 'live', consumer: 'designer', tagIds, enabled: !collapsed })
  const save = (next: WatchedTag[]) => {
    setTags(next)
    storage.set(STORAGE_KEYS.watchedTags(projectId), JSON.stringify(next))
  }
  const remove = (id: string) => save(tags.filter((tag) => tag.id !== id))

  return (
    <Collapsible asChild open={!collapsed} onOpenChange={(next) => setPanelCollapsed(!next)}>
      <section
        aria-label={t('tagWatch.title')}
        className={cn(
          'flex min-h-0 shrink-0 flex-col border-t border-border bg-background',
          collapsed ? 'h-10' : tags.length > 0 && 'h-56',
        )}
      >
        <header className="flex h-9 shrink-0 items-center gap-2 border-b border-border/60 px-3">
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <h3 className="min-w-0 truncate text-2xs font-semibold">{t('tagWatch.title')}</h3>
            <Badge
              variant="secondary"
              shape="pill"
              size="sm"
              className="shrink-0 px-2 text-muted-foreground tabular-nums"
            >
              {tags.length}
            </Badge>
          </div>
          <SimpleTooltip content={t('tagWatch.choose')}>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={t('tagWatch.choose')}
              onClick={() => {
                setPanelCollapsed(false)
                setReplacingId(null)
                setOpen(true)
              }}
            >
              <Plus size={14} />
            </Button>
          </SimpleTooltip>
          <SimpleTooltip content={t(collapsed ? 'tagWatch.expand' : 'tagWatch.collapse')}>
            <CollapsibleTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={t(collapsed ? 'tagWatch.expand' : 'tagWatch.collapse')}
              >
                {collapsed ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </Button>
            </CollapsibleTrigger>
          </SimpleTooltip>
        </header>
        {/* Stays mounted while collapsed (hidden), like before. */}
        <CollapsibleContent forceMount hidden={collapsed} className="min-h-0 flex-1 overflow-y-auto">
          {tags.length === 0 ? (
            <p className="px-3 py-5 text-center text-2xs leading-relaxed text-muted-foreground">
              {t('tagWatch.empty')}
            </p>
          ) : (
            tags.map((tag) => {
              const reading = values.data?.values[tag.id]
              const good = reading?.quality.toLowerCase().startsWith('good') && reading.value !== undefined
              const value = good ? formatVariableValue(reading?.value, 120) : '—'
              return (
                <div key={tag.id} className="flex h-8 items-center gap-2 border-b border-border/40 px-3 text-2xs">
                  <span
                    aria-hidden="true"
                    className={cn('size-1.5 shrink-0 rounded-full', good ? 'bg-success' : 'bg-muted-foreground/50')}
                  />
                  <SimpleTooltip content={tag.name}>
                    <span className="min-w-0 flex-1 truncate">{tag.name}</span>
                  </SimpleTooltip>
                  <SimpleTooltip content={reading?.quality ?? t('liveData.noData')}>
                    <span className="max-w-[48%] truncate font-mono tabular-nums">
                      {value}
                      {good && tag.unit ? ` ${tag.unit}` : ''}
                    </span>
                  </SimpleTooltip>
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    className="h-5 shrink-0 px-1 text-3xs"
                    aria-label={`${t('tagManager.change')} ${tag.name}`}
                    onClick={() => {
                      setReplacingId(tag.id)
                      setOpen(true)
                    }}
                  >
                    {t('tagManager.change')}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    className="size-5 shrink-0"
                    aria-label={t('tagWatch.remove', { name: tag.name })}
                    onClick={() => remove(tag.id)}
                  >
                    <X size={11} />
                  </Button>
                </div>
              )
            })
          )}
        </CollapsibleContent>
        <TagManagerDialog
          projectId={projectId}
          open={open}
          onOpenChange={(next) => {
            setOpen(next)
            if (!next) setReplacingId(null)
          }}
          attachedTagIds={tagIds}
          description={
            replacingId
              ? t('tagManager.replaceHint', { name: tags.find((tag) => tag.id === replacingId)?.name ?? '' })
              : undefined
          }
          onPickTag={(picked) => {
            if (!replacingId && tags.some((tag) => tag.id === picked.id)) {
              setReplacingId(picked.id)
              return
            }
            if (replacingId) {
              save(tags.flatMap((tag) => (tag.id === replacingId ? [picked] : tag.id === picked.id ? [] : [tag])))
              setReplacingId(null)
              setOpen(false)
            } else if (!tags.some((tag) => tag.id === picked.id)) save([...tags, picked])
          }}
        />
        {!collapsed && values.isError && (
          <p role="alert" className="shrink-0 px-3 py-1 text-3xs text-destructive">
            {t('tagWatch.readError')}
          </p>
        )}
      </section>
    </Collapsible>
  )
}
