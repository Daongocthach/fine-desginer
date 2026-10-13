import { useMemo, useState, lazy, Suspense } from 'react'
import { ChevronRight, Code2, FileCode2, Folder, Plus, Search } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { paths } from '@/constants/routes'
import { useProject } from '@/features/projects/hooks'
import { useProjectCode } from '@/features/project-code/hooks/useProjectCode'
import type { CodeAsset, CodeUsage } from '@/features/project-code/types'
import { buildScriptTree, type ScriptFileInfo, type ScriptFolder } from '@/features/project-code/utils/code-tree.utils'
// Monaco is large, so the editor loads only when a file is opened.
const CodeEditorDialog = lazy(() =>
  import('@/features/project-code/components/CodeEditorDialog').then((module) => ({
    default: module.CodeEditorDialog,
  })),
)

/**
 * Script library of the project: a tree of virtual folders (`/` in names),
 * the functions each file exports, where it is used and syntax errors.
 * Legacy linked HTML files are listed in a collapsed group.
 */
export function ProjectCodeTab({
  projectId,
  openAssetId,
  onCloseAsset,
}: {
  projectId: string
  openAssetId?: string
  onCloseAsset?: () => void
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const query = useProjectCode(projectId)
  const project = useProject(projectId)
  const canEdit = !!project.data && project.data.accessPermission !== 'VIEW'
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<CodeAsset>()
  const [newKind, setNewKind] = useState<CodeAsset['kind']>()
  const requested = query.data?.find((asset) => asset.id === openAssetId)
  const asset = requested ?? query.data?.find((item) => item.id === selected?.id) ?? selected
  const tree = useMemo(() => buildScriptTree(query.data ?? [], search), [query.data, search])
  const legacyHtml = (query.data ?? []).filter(
    (item) => item.kind === 'HTML' && item.name.toLowerCase().includes(search.toLowerCase()),
  )
  const hasScripts = (query.data ?? []).some((item) => item.kind === 'SCRIPT')

  function close() {
    setSelected(undefined)
    setNewKind(undefined)
    onCloseAsset?.()
  }
  function open(item: CodeAsset) {
    onCloseAsset?.()
    setNewKind(undefined)
    setSelected(item)
  }
  /** Opens the screen of a usage and selects its widget. */
  function openUsage(usage: CodeUsage) {
    if (!usage.screenId) return
    navigate(
      `${paths.designer(usage.screenId)}${usage.widgetId ? `?select=${encodeURIComponent(usage.widgetId)}` : ''}`,
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 overflow-y-auto bg-background p-3 pb-8 sm:pb-10 [padding-bottom:max(2rem,calc(1rem+env(safe-area-inset-bottom,0px)))] text-foreground">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-semibold">
          <Code2 size={16} aria-hidden="true" /> {t('designer.codeTab.title')}
        </h3>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('scripts.codeTab.addScript')}
          title={t('scripts.codeTab.addScript')}
          disabled={!canEdit}
          onClick={() => {
            onCloseAsset?.()
            setSelected(undefined)
            setNewKind('SCRIPT')
          }}
        >
          <Plus size={16} />
        </Button>
      </div>
      <Input
        aria-label={t('designer.codeTab.searchLabel')}
        placeholder={t('scripts.codeTab.searchPlaceholder')}
        startIcon={<Search size={14} />}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="h-8 pl-8 text-xs"
      />
      {query.isPending && <p role="status">{t('designer.codeTab.loading')}</p>}
      {query.error && (
        <div
          role="alert"
          className="rounded-md border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
        >
          <p>{query.error.message}</p>
          <Button variant="outline" size="xs" className="mt-2" onClick={() => void query.refetch()}>
            {t('localization.retry')}
          </Button>
        </div>
      )}
      {openAssetId && query.data && !requested && (
        <p
          role="alert"
          className="rounded-md border border-rose-200 bg-rose-50 p-2 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
        >
          {t('designer.codeTab.linkedNotFound')}
        </p>
      )}
      <section aria-label={t('scripts.codeTab.scripts')} className="space-y-1">
        {query.data && !hasScripts && <p className="text-xs text-muted-foreground">{t('designer.codeTab.empty')}</p>}
        <FolderView folder={tree} depth={0} onOpen={open} onOpenUsage={openUsage} />
        <p className="pt-1 text-[11px] text-muted-foreground">{t('scripts.codeTab.foldersHint')}</p>
      </section>
      {legacyHtml.length > 0 && (
        <details className="rounded-lg border border-border/70 p-2 text-xs">
          <summary className="cursor-pointer font-semibold">
            {t('scripts.codeTab.legacyHtml', { count: legacyHtml.length })}
          </summary>
          <p className="my-2 text-[11px] text-muted-foreground">{t('scripts.codeTab.legacyHtmlHint')}</p>
          <ul className="space-y-1.5">
            {legacyHtml.map((item) => (
              <li key={item.id} className="flex items-center gap-1.5">
                <Button variant="outline" size="xs" className="min-w-0 flex-1 justify-start" onClick={() => open(item)}>
                  <FileCode2 size={13} className="text-orange-600" />
                  <span className="truncate font-mono">{item.name}</span>
                </Button>
                <Button
                  variant="ghost"
                  size="xs"
                  disabled={!item.usages.some((usage) => usage.screenId)}
                  title={t('scripts.codeTab.moveIntoWidgetHint')}
                  onClick={() => {
                    const usage = item.usages.find((entry) => entry.screenId)
                    if (usage) openUsage(usage)
                  }}
                >
                  {t('scripts.codeTab.moveIntoWidget')}
                </Button>
              </li>
            ))}
          </ul>
        </details>
      )}
      {(asset || newKind) && (
        <Suspense fallback={null}>
          <CodeEditorDialog
            key={asset?.id ?? newKind}
            projectId={projectId}
            asset={asset}
            kind={asset?.kind ?? newKind!}
            onClose={close}
            canEdit={canEdit}
          />
        </Suspense>
      )}
    </div>
  )
}

function FolderView({
  folder,
  depth,
  onOpen,
  onOpenUsage,
}: {
  folder: ScriptFolder
  depth: number
  onOpen: (asset: CodeAsset) => void
  onOpenUsage: (usage: CodeUsage) => void
}) {
  return (
    <ul className="space-y-1" style={depth ? { paddingLeft: 10 } : undefined}>
      {folder.folders.map((child) => (
        <li key={child.path}>
          <details open className="group">
            <summary className="flex cursor-pointer list-none items-center gap-1 rounded-md px-1 py-0.5 text-xs font-medium hover:bg-accent">
              <ChevronRight size={12} className="transition-transform group-open:rotate-90" aria-hidden="true" />
              <Folder size={13} className="text-amber-500" aria-hidden="true" />
              {child.name}
            </summary>
            <FolderView folder={child} depth={depth + 1} onOpen={onOpen} onOpenUsage={onOpenUsage} />
          </details>
        </li>
      ))}
      {folder.files.map((file) => (
        <li key={file.asset.id}>
          <ScriptFileItem file={file} onOpen={onOpen} onOpenUsage={onOpenUsage} />
        </li>
      ))}
    </ul>
  )
}

function ScriptFileItem({
  file,
  onOpen,
  onOpenUsage,
}: {
  file: ScriptFileInfo
  onOpen: (asset: CodeAsset) => void
  onOpenUsage: (usage: CodeUsage) => void
}) {
  const { t } = useTranslation()
  const usages = file.asset.usages
  const unused = usages.length === 0 && file.importedBy.length === 0
  return (
    <div className="rounded-lg border border-border/70 bg-card/50 p-1.5">
      <div className="flex items-center gap-1.5">
        <Button
          variant="ghost"
          size="xs"
          className="min-w-0 flex-1 justify-start px-1"
          title={file.asset.name}
          onClick={() => onOpen(file.asset)}
        >
          <FileCode2 size={13} className="shrink-0 text-amber-500" />
          <span className="truncate font-mono">{file.fileName}</span>
        </Button>
        {file.analysis.syntaxError && (
          <Badge variant="destructive" size="sm" title={file.analysis.syntaxError.message}>
            {t('scripts.codeTab.syntaxError', { line: file.analysis.syntaxError.line })}
          </Badge>
        )}
        {usages.length > 0 && (
          <Badge
            variant="info"
            size="sm"
            aria-label={t('scripts.codeTab.usageCount', { count: usages.length })}
            title={t('scripts.codeTab.usageCount', { count: usages.length })}
          >
            {usages.length}
          </Badge>
        )}
        {unused && (
          <Badge variant="offline" size="sm">
            {t('scripts.codeTab.unused')}
          </Badge>
        )}
      </div>
      {file.analysis.functions.length > 0 && (
        <ul className="mt-1 flex flex-wrap gap-1 px-1" aria-label={t('scripts.codeTab.functions')}>
          {file.analysis.functions.map((fn) => (
            <li key={fn.name} className="rounded bg-muted px-1 font-mono text-[10px] text-muted-foreground">
              {fn.name}()
            </li>
          ))}
        </ul>
      )}
      {(usages.length > 0 || file.importedBy.length > 0) && (
        <details className="mt-1 px-1 text-[11px]">
          <summary className="cursor-pointer text-muted-foreground">{t('scripts.codeTab.whereUsed')}</summary>
          <ul className="mt-1 space-y-0.5">
            {usages.map((usage, index) => (
              <li key={`${usage.widgetId ?? usage.handlerId ?? ''}:${usage.event ?? ''}:${index}`}>
                <Button
                  variant="link"
                  size="xs"
                  className="h-auto p-0 text-[11px]"
                  disabled={!usage.screenId}
                  onClick={() => onOpenUsage(usage)}
                >
                  {usage.kind === 'project'
                    ? t('scripts.usage.project')
                    : `${usage.screenName ?? ''}${usage.widgetName ? ` › ${usage.widgetName}` : ''}`}
                  {usage.event ? ` · ${t(`scripts.events.${usage.event}`, usage.event)}` : ''}
                  {usage.function ? ` → ${usage.function}()` : ''}
                </Button>
              </li>
            ))}
            {file.importedBy.map((name) => (
              <li key={name} className="text-muted-foreground">
                {t('scripts.codeTab.importedBy', { name })}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}
