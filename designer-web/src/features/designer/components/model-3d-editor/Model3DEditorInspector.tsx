import { Eye, EyeOff, Focus, PencilLine, ScanEye } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/common/components/ui/tabs'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { useModel3DEditorStore } from '@/features/widgets/stores/model-3d-editor.store'
import type { DesignerWidget, WidgetAction, WidgetBinding, WidgetConfig } from '@/features/widgets/types'
import { partDisplayName } from '@/features/widgets/utils/model-3d-editor.utils'
import { objectSelectionKey } from '@/features/widgets/utils/model-3d-objects.utils'
import { cn } from '@/utils/cn'
import { InspectorSectionsContext, useInspectorSectionsState } from '../../hooks/useInspectorSections'
import type { Model3DEditing } from '../../hooks/useModel3DEditing'
import type { Model3DPartCommands } from '../../hooks/useModel3DPartCommands'
import { InspectorCardList, InspectorHeader } from '../InspectorSection'
import { InspectorIconButton } from '../inspector/InspectorButtons'
import { Model3DJointControls } from '../inspector/Model3DJointControls'
import { Model3DJointDetect } from '../inspector/Model3DJointDetect'
import { Model3DEquipmentParams } from '../inspector/Model3DEquipmentParams'
import { Model3DObjectBindings, Model3DObjectEditor } from '../inspector/Model3DObjectEditor'
import { Model3DPartBindings } from '../inspector/Model3DPartBindings'
import { Model3DPartInteraction } from '../inspector/Model3DPartInteraction'
import { Model3DPartLabels } from '../inspector/Model3DPartLabels'
import { Model3DPartLook } from '../inspector/Model3DPartLook'
import { Model3DMultiPartPanel } from './Model3DMultiPartPanel'
import { Model3DSceneSettings } from './Model3DSceneSettings'

type PartTab = 'design' | 'motion' | 'data' | 'interaction'

interface Model3DEditorInspectorProps {
  widget: DesignerWidget
  /** Widgets of the screen (popup targets of part actions). */
  widgets: DesignerWidget[]
  projectId?: string
  editing: Model3DEditing
  commands: Model3DPartCommands
  onConfigChange: (patch: WidgetConfig) => void
  onBindingsChange: (bindings: WidgetBinding[]) => void
  onActionsChange: (actions: WidgetAction[]) => void
  onOpenCode?: (assetId?: string) => void
  onRename: (key: string) => void
}

/**
 * Right column of the 3D editor, laid out like the designer's inspector: a
 * header naming what is edited, tabs, and collapsible sections. A part has
 * Design | Motion | Data | Interaction, a scene object Design | Data; several
 * parts get the bulk panel, nothing selected the scene settings.
 */
export function Model3DEditorInspector(props: Model3DEditorInspectorProps) {
  const sections = useInspectorSectionsState()
  const [tab, setTab] = useState<PartTab>('design')
  return (
    <InspectorSectionsContext.Provider value={sections}>
      <div className="flex h-full min-h-0 flex-col bg-background">
        <InspectorBody {...props} tab={tab} onTabChange={setTab} />
      </div>
    </InspectorSectionsContext.Provider>
  )
}

function InspectorBody({
  widget,
  widgets,
  projectId,
  editing,
  commands,
  onConfigChange,
  onBindingsChange,
  onActionsChange,
  onOpenCode,
  onRename,
  tab,
  onTabChange,
}: Model3DEditorInspectorProps & { tab: PartTab; onTabChange: (tab: PartTab) => void }) {
  const { t } = useTranslation()
  const { settings, tree, selection, selectedKeys, selectedPart, selectedObject } = editing
  const { setPicking, setTest } = useModel3DEditorStore.getState()

  if (selectedKeys.length > 1)
    return (
      <>
        <InspectorHeader title={t('designer.model3d.editor.multi.title', { count: selectedKeys.length })} />
        <Scroll>
          <Model3DMultiPartPanel
            widget={widget}
            keys={selectedKeys}
            settings={settings}
            projectId={projectId}
            commands={commands}
            onConfigChange={onConfigChange}
            onBindingsChange={onBindingsChange}
          />
        </Scroll>
      </>
    )

  if (selectedObject) {
    const key = objectSelectionKey(selectedObject.id)
    const objectTab = tab === 'data' ? 'data' : 'design'
    return (
      <>
        <InspectorHeader
          title={selectedObject.name ?? `${t(`designer.model3d.objects.kinds.${selectedObject.kind}`)} ${selectedObject.id}`}
          subtitle={t(`designer.model3d.objects.kinds.${selectedObject.kind}`)}
          actions={<HeaderAction label={t('designer.model3d.editor.actions.focus')} icon={<Focus />} onClick={() => commands.focus(key)} />}
        />
        <InspectorTabs
          value={objectTab}
          onChange={onTabChange}
          tabs={{
            design: (
              <>
                <Model3DObjectEditor
                  key={selectedObject.id}
                  object={selectedObject}
                  onUpdate={(patch) => editing.sceneObjects.update(selectedObject.id, patch)}
                  onRemove={() => editing.sceneObjects.remove(selectedObject.id)}
                />
                <Model3DEquipmentParams
                  key={`${selectedObject.id}:${JSON.stringify(selectedObject.equipment?.params ?? {})}`}
                  object={selectedObject}
                  projectId={projectId}
                  onApply={(params) => editing.sceneObjects.regenerate(selectedObject.id, params)}
                />
                <Model3DPartLabels
                  widget={widget}
                  part={{ key, name: selectedObject.name ?? selectedObject.id, isMesh: true, children: [] }}
                  settings={settings}
                  projectId={projectId}
                  onConfigChange={onConfigChange}
                  onBindingsChange={onBindingsChange}
                />
              </>
            ),
            data: (
              <Model3DObjectBindings
                widget={widget}
                object={selectedObject}
                projectId={projectId}
                onBindingsChange={onBindingsChange}
              />
            ),
          }}
        />
      </>
    )
  }

  if (!selectedPart)
    return (
      <>
        <InspectorHeader title={t('designer.model3d.editor.sections.scene')} subtitle={settings.modelName || widget.name} />
        <Scroll>
          <Model3DSceneSettings settings={settings} onConfigChange={onConfigChange} />
        </Scroll>
      </>
    )

  const part = selectedPart
  const name = partDisplayName(part, settings.partNames)
  const hidden = settings.parts[part.key]?.visible === false
  const isolated = commands.isIsolated(part.key)
  const label = (id: string) => t(`designer.model3d.editor.actions.${id}`)
  return (
    <>
      <InspectorHeader
        title={name}
        subtitle={name === part.name ? part.key : t('designer.model3d.editor.meta.original', { name: part.name })}
        actions={
          <>
            <HeaderAction label={label('rename')} icon={<PencilLine />} onClick={() => onRename(part.key)} />
            <HeaderAction label={label('focus')} icon={<Focus />} onClick={() => commands.focus(part.key)} />
            <HeaderAction
              label={label(isolated ? 'unisolate' : 'isolate')}
              icon={<ScanEye />}
              active={isolated}
              onClick={() => commands.toggleIsolate(part.key)}
            />
            <HeaderAction
              label={label(hidden ? 'show' : 'hide')}
              icon={hidden ? <EyeOff /> : <Eye />}
              onClick={() => commands.toggleHidden([part.key])}
            />
          </>
        }
      />
      <InspectorTabs
        value={tab}
        onChange={onTabChange}
        tabs={{
          design: (
            <>
              <Model3DPartLook part={part} settings={settings} onConfigChange={onConfigChange} />
              <Model3DPartLabels
                widget={widget}
                part={part}
                settings={settings}
                projectId={projectId}
                onConfigChange={onConfigChange}
                onBindingsChange={onBindingsChange}
              />
            </>
          ),
          motion: (
            <>
              <Model3DJointControls
                key={`joint-${part.key}`}
                part={part}
                tree={tree}
                settings={settings}
                picking={selection?.picking ?? false}
                onPickingChange={(picking) => setPicking(widget.id, picking)}
                test={selection?.test ?? { angle: 0, move: 0 }}
                onTestChange={(test) => setTest(widget.id, test)}
                onConfigChange={onConfigChange}
              />
              <Model3DJointDetect
                projectId={projectId}
                part={part}
                tree={tree}
                settings={settings}
                onConfigChange={onConfigChange}
              />
            </>
          ),
          data: (
            <Model3DPartBindings
              key={part.key}
              widget={widget}
              part={part}
              settings={settings}
              projectId={projectId}
              onConfigChange={onConfigChange}
              onBindingsChange={onBindingsChange}
            />
          ),
          interaction: (
            <Model3DPartInteraction
              widget={widget}
              widgets={widgets}
              part={part}
              settings={settings}
              projectId={projectId}
              onConfigChange={onConfigChange}
              onActionsChange={onActionsChange}
              onOpenCode={onOpenCode}
            />
          ),
        }}
      />
    </>
  )
}

function Scroll({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <InspectorCardList flat>{children}</InspectorCardList>
    </div>
  )
}

function HeaderAction({
  label,
  icon,
  active = false,
  onClick,
}: {
  label: string
  icon: ReactNode
  active?: boolean
  onClick: () => void
}) {
  return (
    <SimpleTooltip content={label}>
      <InspectorIconButton
        type="button"
        aria-label={label}
        aria-pressed={active || undefined}
        className={cn(active && 'bg-primary/10 text-primary hover:text-primary')}
        onClick={onClick}
      >
        {icon}
      </InspectorIconButton>
    </SimpleTooltip>
  )
}

/** Tabs of the inspector, styled like the designer's right sidebar (blue underline on the active one). */
function InspectorTabs<T extends PartTab>({
  value,
  onChange,
  tabs,
}: {
  value: T
  onChange: (tab: T) => void
  tabs: Partial<Record<T, ReactNode>>
}) {
  const { t } = useTranslation()
  const ids = Object.keys(tabs) as T[]
  return (
    <Tabs value={value} onValueChange={(next) => onChange(next as T)} className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex h-11 shrink-0 items-center border-b border-border bg-card px-1">
        <TabsList
          aria-label={t('designer.model3d.editor.inspectorTabs.label')}
          className="grid h-full w-full rounded-none bg-transparent p-0"
          style={{ gridTemplateColumns: `repeat(${ids.length}, minmax(0, 1fr))` }}
        >
          {ids.map((id) => (
            <TabsTrigger
              key={id}
              value={id}
              className="relative h-full w-full rounded-none border-b-2 border-transparent bg-transparent px-1 py-0 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground data-[state=active]:border-primary data-[state=active]:font-semibold data-[state=active]:text-primary data-[state=active]:shadow-none"
            >
              {t(`designer.model3d.editor.inspectorTabs.${id}`)}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      {ids.map((id) => (
        <TabsContent key={id} value={id} className="mt-0 min-h-0 flex-1 overflow-y-auto">
          <InspectorCardList flat>{tabs[id]}</InspectorCardList>
        </TabsContent>
      ))}
    </Tabs>
  )
}
