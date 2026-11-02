import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle, ArrowRightLeft, Link2Off, RefreshCw } from 'lucide-react'
import { Badge } from '@/common/components/ui/badge'
import { Button, buttonVariants } from '@/common/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/common/components/ui/dialog'
import { toast } from '@/common/components/ui/sonner'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/common/components/ui/tabs'
import { paths } from '@/constants/routes'
import { useProjectTags } from '@/features/tags/hooks'
import { tagBelongsToProject } from '@/features/widgets/utils/binding-values.utils'
import { getErrorMessage } from '@/services/api'
import { useTagUsages } from '../hooks/useTagUsages'
import { replaceTagInProject, type TagUsage } from '../services/tag-usages.service'
import { useOptionalDesignerStore } from '../stores/designer.store'
import { replaceTagInWidgets } from '../utils/tag-replace.utils'
import { TagPicker } from './TagPicker'

interface TagUsagesDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId?: string
  /** Screen open in the designer: its widgets can be selected and changed here. */
  screenId?: string
  /** Tag shown when the dialog opens (e.g. "Where used" of the tag manager). */
  initialTagId?: string
}

const VIEWS = ['tag', 'broken', 'unused'] as const
type View = (typeof VIEWS)[number]

const isView = (value: string): value is View => (VIEWS as readonly string[]).includes(value)

/**
 * Tag cross-reference of the project: where a tag is used (all screens and
 * event handlers), references to tags that no longer exist, tags nothing
 * uses, and replacing a tag by another on the open screen (undoable).
 */
export function TagUsagesDialog({ open, onOpenChange, projectId, screenId, initialTagId }: TagUsagesDialogProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [view, setView] = useState<View>('tag')
  const [tagId, setTagId] = useState<string | undefined>(initialTagId)
  const [replacement, setReplacement] = useState<string>()
  const [replacingAll, setReplacingAll] = useState(false)
  const [confirmAll, setConfirmAll] = useState(false)
  const tagsQuery = useProjectTags(projectId, open)
  const usagesQuery = useTagUsages(projectId, open)
  const widgets = useOptionalDesignerStore((state) => state.widgets)
  const actions = useOptionalDesignerStore((state) => state.actions)
  const tags = useMemo(
    () => (tagsQuery.data ?? []).filter((tag) => tagBelongsToProject(tag, projectId)),
    [projectId, tagsQuery.data],
  )
  const tagName = useMemo(() => new Map(tags.map((tag) => [tag.id.toLowerCase(), tag.name])), [tags])
  const report = usagesQuery.data
  const usages = useMemo(
    () => (tagId ? (report?.usages ?? []).filter((usage) => usage.tagId === tagId.toLowerCase()) : []),
    [report, tagId],
  )
  const onScreen = useMemo(
    () => (tagId ? replaceTagInWidgets(widgets, tagId, tagId === replacement ? '' : (replacement ?? '')) : null),
    [replacement, tagId, widgets],
  )
  const otherScreens = new Set(
    usages.filter((usage) => usage.screenId && usage.screenId !== screenId).map((usage) => usage.screenId),
  ).size

  const openUsage = (usage: TagUsage) => {
    if (!usage.screenId) return
    if (usage.screenId === screenId && usage.widgetId) {
      actions.select([usage.widgetId])
      onOpenChange(false)
      return
    }
    onOpenChange(false)
    navigate(
      `${paths.designer(usage.screenId)}${usage.widgetId ? `?select=${encodeURIComponent(usage.widgetId)}` : ''}`,
    )
  }
  const replaceOnScreen = () => {
    if (!tagId || !replacement) return
    const result = replaceTagInWidgets(widgets, tagId, replacement)
    if (!result.changed) return
    actions.replaceWidgets(result.widgets)
    toast.success(
      t('designer.tagUsages.replaced', {
        count: result.changed,
        from: tagName.get(tagId.toLowerCase()) ?? tagId,
        to: tagName.get(replacement.toLowerCase()) ?? replacement,
      }),
    )
    void usagesQuery.refetch()
  }

  const replaceEverywhere = async () => {
    if (!tagId || !replacement || !projectId) return
    setReplacingAll(true)
    try {
      const result = await replaceTagInProject(projectId, tagId, replacement)
      toast.success(
        t('designer.tagUsages.replacedProject', {
          screens: result.screenIds.length,
          count: result.changes + result.handlers,
        }),
      )
      setConfirmAll(false)
      void usagesQuery.refetch()
    } catch (error) {
      toast.error(getErrorMessage(error, t('designer.tagUsages.replaceProjectError')))
    } finally {
      setReplacingAll(false)
    }
  }

  const usageList = (items: readonly TagUsage[], showTag = false) =>
    items.length === 0 ? (
      <p className="py-6 text-center text-xs text-muted-foreground">{t('designer.tagUsages.none')}</p>
    ) : (
      <ul className="divide-y divide-border rounded-lg border border-border">
        {items.map((usage, index) => (
          <li key={`${usage.tagId}:${usage.widgetId}:${usage.kind}:${usage.detail}:${index}`}>
            <Button
              type="button"
              variant="ghost"
              disabled={!usage.screenId}
              onClick={() => openUsage(usage)}
              className="h-auto w-full justify-start gap-2 whitespace-normal rounded-none px-3 py-2 text-left text-xs font-normal hover:bg-accent/60 hover:text-foreground active:scale-100 disabled:cursor-default disabled:opacity-100 disabled:hover:bg-transparent"
            >
              <Badge variant="secondary" className="shrink-0 text-3xs">
                {t(`designer.tagUsages.kinds.${usage.kind}`, usage.kind)}
              </Badge>
              <span className="min-w-0 flex-1 truncate">
                {showTag && <span className="mr-1.5 font-mono text-muted-foreground">{usage.tagId.slice(0, 8)}…</span>}
                <span className="font-medium">{usage.widgetName ?? t('designer.tagUsages.handler')}</span>
                {usage.detail && <span className="text-muted-foreground"> · {usage.detail}</span>}
              </span>
              <span className="shrink-0 text-muted-foreground">
                {usage.screenName ?? t('designer.tagUsages.projectLevel')}
                {usage.screenId === screenId && ` (${t('designer.tagUsages.thisScreen')})`}
              </span>
            </Button>
          </li>
        ))}
      </ul>
    )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85dvh] max-w-2xl flex-col gap-3 overflow-hidden">
        <DialogHeader>
          <DialogTitle>{t('designer.tagUsages.title')}</DialogTitle>
          <DialogDescription className="sr-only">{t('designer.tagUsages.description')}</DialogDescription>
        </DialogHeader>
        <Tabs
          value={view}
          onValueChange={(next) => isView(next) && setView(next)}
          className="flex min-h-0 flex-1 flex-col gap-3"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <TabsList className="flex-wrap gap-1.5">
              {VIEWS.map((item) => (
                <TabsTrigger
                  key={item}
                  value={item}
                  className={buttonVariants({ size: 'xs', variant: view === item ? 'secondary' : 'ghost' })}
                >
                  {t(`designer.tagUsages.views.${item}`)}
                  {item === 'broken' && report && report.broken.length > 0 && (
                    <Badge variant="destructive" className="ml-1 text-3xs">
                      {report.broken.length}
                    </Badge>
                  )}
                  {item === 'unused' && report && (
                    <span className="ml-1 text-muted-foreground">{report.unusedTagIds.length}</span>
                  )}
                </TabsTrigger>
              ))}
            </TabsList>
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              className="ml-auto"
              aria-label={t('designer.tagUsages.refresh')}
              onClick={() => void usagesQuery.refetch()}
            >
              <RefreshCw size={13} className={usagesQuery.isFetching ? 'animate-spin' : undefined} />
            </Button>
          </div>
          {usagesQuery.error && (
            <p role="alert" className="text-xs text-destructive">
              {getErrorMessage(usagesQuery.error, t('designer.tagUsages.loadError'))}
            </p>
          )}
          <div className="min-h-0 flex-1 overflow-y-auto pr-1">
            <TabsContent value="tag" className="space-y-3">
              <TagPicker
                projectId={projectId}
                tags={tags}
                value={tagId}
                onChange={(id) => {
                  setTagId(id)
                  setReplacement(undefined)
                }}
                label={t('designer.tagUsages.tag')}
              />
              {tagId && (
                <>
                  <p className="text-xs text-muted-foreground">
                    {t('designer.tagUsages.count', { count: usages.length })}
                  </p>
                  {usageList(usages)}
                  <div className="space-y-2 rounded-lg border border-dashed border-border p-3">
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      <ArrowRightLeft size={13} aria-hidden="true" />
                      {t('designer.tagUsages.replaceTitle')}
                    </div>
                    <TagPicker
                      projectId={projectId}
                      tags={tags}
                      value={replacement}
                      onChange={setReplacement}
                      onClear={() => setReplacement(undefined)}
                      label={t('designer.tagUsages.replaceWith')}
                    />
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-2xs text-muted-foreground">
                        {t('designer.tagUsages.replaceOnScreen', { count: onScreen?.changed ?? 0 })}
                        {otherScreens > 0 && ` ${t('designer.tagUsages.replaceOtherScreens', { count: otherScreens })}`}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        disabled={!replacement || !onScreen?.changed}
                        onClick={replaceOnScreen}
                      >
                        {t('designer.tagUsages.replace')}
                      </Button>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-t border-border pt-2">
                      <span className="text-2xs text-muted-foreground">
                        {confirmAll
                          ? t('designer.tagUsages.replaceProjectConfirm')
                          : t('designer.tagUsages.replaceProjectHint')}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant={confirmAll ? 'destructive' : 'outline'}
                        disabled={!replacement || replacement === tagId || replacingAll || usages.length === 0}
                        onClick={() => (confirmAll ? void replaceEverywhere() : setConfirmAll(true))}
                      >
                        {confirmAll ? t('designer.tagUsages.replaceProjectGo') : t('designer.tagUsages.replaceProject')}
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </TabsContent>
            <TabsContent value="broken" className="space-y-3">
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Link2Off size={13} aria-hidden="true" />
                {t('designer.tagUsages.brokenHint')}
              </p>
              {usageList(report?.broken ?? [], true)}
            </TabsContent>
            <TabsContent value="unused" className="space-y-3">
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <AlertTriangle size={13} aria-hidden="true" />
                {t('designer.tagUsages.unusedHint')}
              </p>
              {(report?.unusedTagIds.length ?? 0) === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">{t('designer.tagUsages.none')}</p>
              ) : (
                <ul className="flex flex-wrap gap-1.5">
                  {report?.unusedTagIds.map((id) => (
                    <li key={id}>
                      <Badge variant="outline" className="font-mono text-2xs">
                        {tagName.get(id.toLowerCase()) ?? id}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </TabsContent>
          </div>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
