import { Eye, ListFilter } from 'lucide-react'
import { useDeferredValue, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { SidebarFilterTabs, SidebarSearchHeader } from '@/common/components/ui/sidebar-panel'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { useModel3DEditorStore } from '@/features/widgets/stores/model-3d-editor.store'
import type { DesignerWidget, WidgetConfig } from '@/features/widgets/types'
import {
  boundCountByPart,
  matchParts,
  type Model3DPartFilter,
} from '@/features/widgets/utils/model-3d-editor.utils'
import { cn } from '@/utils/cn'
import type { Model3DEditing } from '../../hooks/useModel3DEditing'
import type { Model3DPartCommands } from '../../hooks/useModel3DPartCommands'
import { Model3DLibrary } from './Model3DLibrary'
import { AddObjectMenu, ObjectRows } from './Model3DObjectRows'
import type { Model3DLibraryItem } from '../../utils/model-3d-equipment.utils'
import { PartMatches, PartTree } from './Model3DPartRows'

type ListTab = 'parts' | 'objects' | 'library'

const FILTERS: readonly Model3DPartFilter[] = ['all', 'joints', 'bound', 'hidden']

interface Model3DEditorSidebarProps {
  widget: DesignerWidget
  projectId?: string
  /** Adds a library component beside the model (a tile clicked). */
  onAddComponent: (item: Model3DLibraryItem) => void
  editing: Model3DEditing
  commands: Model3DPartCommands
  onConfigChange: (patch: WidgetConfig) => void
  onMenu: (key: string, x: number, y: number) => void
}

/**
 * Left column of the 3D editor, styled like the designer's sidebar: a title
 * bar, a search box, Parts | Objects tabs and two-line rows. Searching or
 * filtering lists the matching parts flat, with the assemblies above them.
 */
export function Model3DEditorSidebar({
  widget,
  projectId,
  onAddComponent,
  editing,
  commands,
  onConfigChange,
  onMenu,
}: Model3DEditorSidebarProps) {
  const { t } = useTranslation()
  const widgetId = widget.id
  const { settings, tree, boundKeys, selectedKeys, sceneObjects } = editing
  const [tab, setTab] = useState<ListTab>(settings.modelUrl ? 'parts' : 'objects')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Model3DPartFilter>('all')
  const deferredQuery = useDeferredValue(query)
  const boundCounts = useMemo(() => boundCountByPart(widget.bindings), [widget.bindings])
  const searching = Boolean(deferredQuery.trim()) || filter !== 'all'
  const matches = useMemo(
    () => (searching ? matchParts(tree, deferredQuery, filter, settings, boundKeys) : []),
    [boundKeys, deferredQuery, filter, searching, settings, tree],
  )
  const store = useModel3DEditorStore.getState
  const select = (key: string, additive: boolean) =>
    additive ? store().toggleSelect(widgetId, key) : store().select(widgetId, key)
  const handlers = {
    onSelect: select,
    onFocus: (key: string) => {
      store().select(widgetId, key)
      commands.focus(key)
    },
    onHover: (key: string | null) => store().setHover(widgetId, key),
    onMenu,
    onToggleHidden: (key: string) => commands.toggleHidden([key]),
  }
  const hasOverrides = Object.values(settings.parts).some((style) => style.visible === false)
  const filterLabel = (id: Model3DPartFilter) => t(`designer.model3d.editor.filters.${id}`)

  return (
    <div className="flex h-full min-h-0 flex-col">
      <SidebarSearchHeader
        title={settings.modelName || widget.name || t('designer.model3d.editor.modelTitle')}
        value={query}
        onChange={(value) => {
          setQuery(value)
          if (value && tab === 'objects') setTab('parts')
        }}
        placeholder={t('designer.model3d.editor.search')}
        label={t('designer.model3d.editor.searchLabel')}
        clearLabel={t('designer.model3d.editor.clearSearch')}
        actions={
          tab === 'objects' ? (
            <AddObjectMenu
              disabled={sceneObjects.full}
              onAdd={(kind) => sceneObjects.add(kind)}
              onAddModel={(file) => void sceneObjects.addModel(file)}
            />
          ) : hasOverrides ? (
            <SimpleTooltip content={t('designer.model3d.viewer.showAll')}>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="text-muted-foreground hover:text-foreground"
                aria-label={t('designer.model3d.viewer.showAll')}
                onClick={() =>
                  onConfigChange({
                    parts: Object.fromEntries(
                      Object.entries(settings.parts).map(([key, style]) => {
                        const rest = { ...style }
                        delete rest.visible
                        return [key, rest]
                      }),
                    ),
                  })
                }
              >
                <Eye className="size-4" aria-hidden="true" />
              </Button>
            </SimpleTooltip>
          ) : undefined
        }
      />
      <SidebarFilterTabs<ListTab>
        label={t('designer.model3d.editor.listLabel')}
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'parts', label: t('designer.model3d.editor.tabs.parts') },
          { id: 'objects', label: t('designer.model3d.editor.tabs.objects'), count: settings.objects.length },
          { id: 'library', label: t('designer.model3d.editor.tabs.library') },
        ]}
        trailing={
          tab === 'parts' && (
            <DropdownMenu>
              <SimpleTooltip content={t('designer.model3d.editor.filters.label')}>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    className={cn('h-6 gap-1 px-1.5 text-2xs', filter !== 'all' && 'text-primary')}
                    aria-label={t('designer.model3d.editor.filters.label')}
                  >
                    <ListFilter size={12} aria-hidden="true" />
                    {filter !== 'all' && filterLabel(filter)}
                  </Button>
                </DropdownMenuTrigger>
              </SimpleTooltip>
              <DropdownMenuContent align="end">
                <DropdownMenuRadioGroup value={filter} onValueChange={(value) => setFilter(value as Model3DPartFilter)}>
                  {FILTERS.map((id) => (
                    <DropdownMenuRadioItem key={id} value={id} className="text-xs">
                      {filterLabel(id)}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          )
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-1.5">
        {tab === 'library' ? (
          <Model3DLibrary
            projectId={projectId}
            disabled={sceneObjects.full}
            query={deferredQuery}
            onAdd={onAddComponent}
            onAddModel={(file) => void sceneObjects.addModel(file)}
          />
        ) : tab === 'objects' ? (
          <ObjectRows
            objects={settings.objects}
            bindings={widget.bindings}
            selectedKeys={selectedKeys}
            {...handlers}
          />
        ) : !settings.modelUrl || tree.length === 0 ? (
          <p className="px-3 py-6 text-center text-xs text-muted-foreground">
            {t('designer.model3d.viewer.partsEmpty')}
          </p>
        ) : searching ? (
          matches.length ? (
            <>
              <PartMatches
                matches={matches}
                settings={settings}
                boundCounts={boundCounts}
                selectedKeys={selectedKeys}
                {...handlers}
              />
              {matches.length >= 500 && (
                <p className="px-3 py-2 text-3xs text-muted-foreground">
                  {t('designer.model3d.editor.tooMany', { count: matches.length })}
                </p>
              )}
            </>
          ) : (
            <p className="px-3 py-6 text-center text-xs text-muted-foreground">{t('designer.model3d.editor.noMatch')}</p>
          )
        ) : (
          <PartTree
            tree={tree}
            settings={settings}
            boundCounts={boundCounts}
            selectedKeys={selectedKeys}
            {...handlers}
          />
        )}
      </div>
    </div>
  )
}
