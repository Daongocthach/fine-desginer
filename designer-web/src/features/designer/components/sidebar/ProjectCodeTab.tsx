import { SidebarPanelTitle, SidebarAddButton } from '@/common/components/ui/sidebar-panel'
import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, FileCode2, Search } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { Alert, AlertDescription } from '@/common/components/ui/alert'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { paths } from '@/constants/routes'
import { cn } from '@/utils/cn'
import { useProject } from '@/features/projects/hooks'
import { useProjectCode } from '@/features/project-code/hooks/useProjectCode'
import type { CodeAsset, CodeUsage } from '@/features/project-code/types'
import { preloadCodeEditor } from '@/features/project-code/utils/code-editor-loader.utils'
import { useCodeUsageExpanded } from '@/features/project-code/stores/code-usage-expanded.store'
import { ScriptUsageList } from '@/features/project-code/components/ScriptUsageList'
import { CodeEditorDialog } from '@/features/project-code/components/CodeEditorDialog'
import { StartupScriptCard } from '@/features/project-code/components/StartupScriptCard'
import { GroupChevron, GroupCount, GroupName } from './SidebarGroupLabel'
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
        <section aria-label={t('scripts.codeTab.scripts')}>
          {query.data && !hasScripts && <p className="text-xs text-muted-foreground">{t('designer.codeTab.empty')}</p>}
          <FolderView folder={tree} depth={0} onOpen={open} onOpenUsage={openUsage} />
        </section>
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

/** Files of a folder and all its subfolders. */
function countFiles(folder: ScriptFolder): number {
  return folder.files.length + folder.folders.reduce((sum, child) => sum + countFiles(child), 0)
}

/**
 * Rail on the left edge of a nested item, lined up under its folder's chevron. It lights up while
 * the file row (`group/row`) is hovered; the last item's rail stops at its first line.
 */
function ItemRail({ isLast }: { isLast: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'absolute top-0 left-0 w-px rounded-full bg-border transition-colors',
        'group-hover/row:bg-primary/70 group-focus-within/row:bg-primary/70',
        isLast ? 'h-[22px]' : 'h-full',
      )}
    />
  )
}

/** Folders as group headers (like the tag manager), their files indented under a rail. */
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
  const total = folder.folders.length + folder.files.length
  const nested = depth > 0
  return (
    <ul className={cn(nested && 'pl-[15px]')}>
      {folder.folders.map((child, index) => (
        <li key={child.path} className={cn('relative', nested && 'pl-5')}>
          {nested && <ItemRail isLast={index === total - 1} />}
          <FolderNode folder={child} depth={depth} onOpen={onOpen} onOpenUsage={onOpenUsage} />
        </li>
      ))}
      {folder.files.map((file, index) => (
        <li key={file.asset.id} className={cn('group/row relative', nested && 'pl-5')}>
          {nested && <ItemRail isLast={folder.folders.length + index === total - 1} />}
          <ScriptFileItem file={file} onOpen={onOpen} onOpenUsage={onOpenUsage} />
        </li>
      ))}
    </ul>
  )
}

function FolderNode({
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
  const [collapsed, setCollapsed] = useState(false)
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        aria-expanded={!collapsed}
        onClick={() => setCollapsed((value) => !value)}
        className="group/header flex h-8 w-full items-center justify-start gap-1 rounded-lg px-2 text-left hover:bg-transparent"
      >
        <span className="flex min-w-0 flex-1 items-center">
          <GroupName>{folder.name}</GroupName>
        </span>
        <GroupChevron collapsed={collapsed} />
        <GroupCount value={countFiles(folder)} />
      </Button>
      {!collapsed && <FolderView folder={folder} depth={depth + 1} onOpen={onOpen} onOpenUsage={onOpenUsage} />}
    </>
  )
}

/** One line per file: its name only; the count and chevron at the end open where it is used. */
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
  const expanded = useCodeUsageExpanded((state) => state.expandedId === file.asset.id)
  const toggleExpanded = useCodeUsageExpanded((state) => state.toggle)
  const usages = file.asset.usages
  const usageCount = usages.length + file.importedBy.length
  const error = file.analysis.syntaxError
  const status = error
    ? t('scripts.codeTab.syntaxError', { line: error.line })
    : usageCount
      ? undefined
      : t('scripts.codeTab.unused')
  return (
    <div>
      <div
        className={cn('flex h-8 items-center gap-0.5 rounded-md hover:bg-accent/60', expanded && 'bg-accent/60')}
      >
        <SimpleTooltip content={error ? `${file.asset.name} — ${status}: ${error.message}` : file.asset.name}>
          <Button
            variant="ghost"
            size="xs"
            className="h-full min-w-0 flex-1 justify-start rounded-md px-1.5 font-normal hover:bg-transparent"
            onClick={() => onOpen(file.asset)}
          >
            <span
              className={cn(
                'truncate text-xs',
                error ? 'text-destructive' : usageCount ? 'text-foreground' : 'text-muted-foreground',
              )}
            >
              {file.fileName}
            </span>
            {status && <span className="sr-only">{status}</span>}
          </Button>
        </SimpleTooltip>
        {usageCount > 0 && (
          <SimpleTooltip content={t('scripts.codeTab.whereUsed')}>
            <Button
              variant="ghost"
              size="xs"
              className="h-6 shrink-0 gap-0.5 px-1 text-2xs text-muted-foreground tabular-nums hover:text-foreground"
              aria-label={t('scripts.codeTab.whereUsed')}
              aria-expanded={expanded}
              onClick={() => toggleExpanded(file.asset.id)}
            >
              {usageCount}
              <ChevronDown size={14} className={cn('transition-transform', expanded && 'rotate-180')} />
            </Button>
          </SimpleTooltip>
        )}
      </div>
      {expanded && usageCount > 0 && (
        <ScriptUsageList usages={usages} importedBy={file.importedBy} onOpenUsage={onOpenUsage} />
      )}
    </div>
  )
}
