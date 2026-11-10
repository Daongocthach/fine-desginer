import { SidebarPanelTitle, SidebarAddButton } from '@/common/components/ui/sidebar-panel'
import { useEffect, useMemo, useState } from 'react'
import { ChevronRight, FileCode2, Folder, Search } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { Alert, AlertDescription } from '@/common/components/ui/alert'
import { CountBadge } from '@/common/components/ui/count-badge'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Card } from '@/common/components/ui/card'
import { Input } from '@/common/components/ui/input'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { paths } from '@/constants/routes'
import { useProject } from '@/features/projects/hooks'
import { useProjectCode } from '@/features/project-code/hooks/useProjectCode'
import type { CodeAsset, CodeUsage } from '@/features/project-code/types'
import { preloadCodeEditor } from '@/features/project-code/utils/code-editor-loader.utils'
import { CodeEditorDialog } from '@/features/project-code/components/CodeEditorDialog'
import { StartupScriptCard } from '@/features/project-code/components/StartupScriptCard'
import { DatabaseQueryTagList } from '@/features/datasources/components/DatabaseQueryTagList'
import { buildScriptTree, type ScriptFileInfo, type ScriptFolder } from '@/features/project-code/utils/code-tree.utils'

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
  useEffect(() => {
    if (canEdit) preloadCodeEditor()
  }, [canEdit])
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<CodeAsset>()
  const [newKind, setNewKind] = useState<CodeAsset['kind']>()
  const requested = query.data?.find((asset) => asset.id === openAssetId)
  const asset = requested ?? query.data?.find((item) => item.id === selected?.id) ?? selected
  const tree = useMemo(() => buildScriptTree(query.data ?? [], search), [query.data, search])
  const legacyHtml = (query.data ?? []).filter(
    (item) => item.kind === 'HTML' && item.name.toLowerCase().includes(search.toLowerCase()),
  )
  const scripts = useMemo(() => (query.data ?? []).filter((item) => item.kind === 'SCRIPT'), [query.data])
  const hasScripts = scripts.length > 0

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
    <div className="flex h-full min-h-0 flex-col bg-background text-foreground">
      <div className="flex min-h-13 shrink-0 items-center justify-between gap-2 border-b border-border px-3 py-2.5">
        <SidebarPanelTitle>{t('designer.codeTab.title')}</SidebarPanelTitle>
        <SidebarAddButton
          label={t('scripts.codeTab.addScript')}
          disabled={!canEdit}
          onClick={() => {
            onCloseAsset?.()
            setSelected(undefined)
            setNewKind('SCRIPT')
          }}
        />
      </div>
      <div className="shrink-0 px-3 pt-2.5 pb-2">
        <Input
          aria-label={t('designer.codeTab.searchLabel')}
          placeholder={t('scripts.codeTab.searchPlaceholder')}
          startIcon={<Search size={14} />}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 pb-8">
        {query.isPending && <p role="status">{t('designer.codeTab.loading')}</p>}
        {query.error && (
          <Alert variant="destructive" className="rounded-md p-2.5">
            <AlertDescription>
              <p>{query.error.message}</p>
              <Button variant="outline" size="xs" className="mt-2" onClick={() => void query.refetch()}>
                {t('localization.retry')}
              </Button>
            </AlertDescription>
          </Alert>
        )}
        {openAssetId && query.data && !requested && (
          <Alert variant="destructive" className="rounded-md p-2">
            <AlertDescription>{t('designer.codeTab.linkedNotFound')}</AlertDescription>
          </Alert>
        )}
        {query.data && hasScripts && (
          <StartupScriptCard
            projectId={projectId}
            scripts={scripts}
            canEdit={canEdit}
            projectRunning={project.data?.status === 'RUNNING'}
          />
        )}
        <section aria-label={t('scripts.codeTab.scripts')} className="space-y-1">
          {query.data && !hasScripts && <p className="text-xs text-muted-foreground">{t('designer.codeTab.empty')}</p>}
          <FolderView folder={tree} depth={0} onOpen={open} onOpenUsage={openUsage} />
        </section>
        {/* HTTP APIs scripts call with `ctx.api(name)`; same list as the Database tab. */}
        <DatabaseQueryTagList
          type="HTTP_API"
          projectId={projectId}
          canEdit={canEdit}
          className="border-t border-b-0 px-0 pt-3"
          listClassName=""
        />
        {legacyHtml.length > 0 && (
          <details className="rounded-lg border border-border/70 p-2 text-xs">
            <summary className="cursor-pointer font-semibold">
              {t('scripts.codeTab.legacyHtml', { count: legacyHtml.length })}
            </summary>
            <ul className="space-y-1.5">
              {legacyHtml.map((item) => (
                <li key={item.id} className="flex items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="xs"
                    className="min-w-0 flex-1 justify-start"
                    onClick={() => open(item)}
                  >
                    <FileCode2 size={13} className="text-warning" />
                    <span className="truncate font-mono">{item.name}</span>
                  </Button>
                  <SimpleTooltip content={t('scripts.codeTab.moveIntoWidgetHint')}>
                    <span className="inline-flex">
                      <Button
                        variant="ghost"
                        size="xs"
                        disabled={!item.usages.some((usage) => usage.screenId)}
                        onClick={() => {
                          const usage = item.usages.find((entry) => entry.screenId)
                          if (usage) openUsage(usage)
                        }}
                      >
                        {t('scripts.codeTab.moveIntoWidget')}
                      </Button>
                    </span>
                  </SimpleTooltip>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
      {(asset || newKind) && (
        <CodeEditorDialog
          key={asset?.id ?? newKind}
          projectId={projectId}
          asset={asset}
          kind={asset?.kind ?? newKind!}
          onClose={close}
          canEdit={canEdit}
        />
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
              <Folder size={13} className="text-warning" aria-hidden="true" />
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
    <Card className="border-border/70 bg-card/50 p-1.5">
      <div className="flex items-center gap-1.5">
        <SimpleTooltip content={file.asset.name}>
          <Button
            variant="ghost"
            size="xs"
            className="min-w-0 flex-1 justify-start px-1"
            onClick={() => onOpen(file.asset)}
          >
            <FileCode2 size={13} className="shrink-0 text-warning" />
            <span className="truncate font-mono">{file.fileName}</span>
          </Button>
        </SimpleTooltip>
        {file.analysis.syntaxError && (
          <SimpleTooltip content={file.analysis.syntaxError.message}>
            <Badge variant="destructive">
              {t('scripts.codeTab.syntaxError', { line: file.analysis.syntaxError.line })}
            </Badge>
          </SimpleTooltip>
        )}
        {usages.length > 0 && (
          <SimpleTooltip content={t('scripts.codeTab.usageCount', { count: usages.length })}>
            <CountBadge value={usages.length} aria-label={t('scripts.codeTab.usageCount', { count: usages.length })} />
          </SimpleTooltip>
        )}
        {unused && <Badge variant="offline">{t('scripts.codeTab.unused')}</Badge>}
      </div>
      {file.analysis.functions.length > 0 && (
        <ul className="mt-1 flex flex-wrap gap-1 px-1" aria-label={t('scripts.codeTab.functions')}>
          {file.analysis.functions.map((fn) => (
            <li key={fn.name} className="rounded bg-muted px-1 font-mono text-3xs text-muted-foreground">
              {fn.name}()
            </li>
          ))}
        </ul>
      )}
      {(usages.length > 0 || file.importedBy.length > 0) && (
        <details className="mt-1 px-1 text-2xs">
          <summary className="cursor-pointer text-muted-foreground">{t('scripts.codeTab.whereUsed')}</summary>
          <ul className="mt-1 space-y-0.5">
            {usages.map((usage, index) => (
              <li key={`${usage.widgetId ?? usage.handlerId ?? ''}:${usage.event ?? ''}:${index}`}>
                <Button
                  variant="link"
                  size="xs"
                  className="h-auto p-0 text-2xs"
                  disabled={!usage.screenId}
                  onClick={() => onOpenUsage(usage)}
                >
                  {usage.kind === 'startup'
                    ? t('scripts.usage.startup')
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
    </Card>
  )
}
