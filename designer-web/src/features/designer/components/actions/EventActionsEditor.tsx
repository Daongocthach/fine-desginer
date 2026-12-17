import { useState, type DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { CountBadge } from '@/common/components/ui/count-badge'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import type { CodeAsset } from '@/features/project-code/types'
import { parseScriptExports } from '@/features/project-code/utils/script-exports'
import type { WidgetAction } from '@/features/widgets/types'
import { eventOptionsOf, type EventActionType } from '@/features/widgets/utils/event-actions.utils'
import {
  actionKey,
  chainsOf,
  createAction,
  moveItem,
  replaceEventChain,
  withEventOptions,
} from '../../utils/event-actions-editor.utils'
import type { TagOption } from '../../utils/tag-picker.utils'
import { EventActionStep } from './EventActionStep'
import { ActionTypeMenuContent, EventOptionsSection } from './EventChainParts'
import type { Model3DTargetOption } from './event-action-meta.utils'
import type { LanguageOption } from './ScadaActionForms'

export interface EventActionsEditorProps {
  actions: readonly WidgetAction[] | undefined
  /** Events offered by this source (widget, screen or project), in display order. */
  events: readonly string[]
  /** Events always shown, even without actions. */
  pinnedEvents?: readonly string[]
  onChange: (actions: WidgetAction[]) => void
  disabled?: boolean
  pages: ReadonlyArray<{ id: string; name: string }>
  popups: ReadonlyArray<{ id: string; name: string; disabled?: boolean }>
  scripts: readonly CodeAsset[]
  tags: readonly TagOption[]
  writableTags: readonly TagOption[]
  /** Tags the VALUE_CHANGE event may watch (the widget's bindings). */
  watchableTags?: readonly TagOption[]
  onOpenCode?: (assetId?: string) => void
  /** Project languages (SET_LANGUAGE targets). */
  languages?: readonly LanguageOption[]
  /** MODEL_3D widgets on the current screen (FOCUS_3D targets). */
  model3DWidgets?: readonly Model3DTargetOption[]
  /** Preferred default target for FOCUS_3D (e.g. current MODEL_3D widget in PART_CLICK). */
  defaultFocus3DTarget?: string
}

/**
 * Ordered action chains per event. Every event shows its actions in run
 * order as a collapsible stepper; they are reordered by drag and drop or the
 * up/down buttons, and the saved `sortOrder` follows the shown order.
 */
export function EventActionsEditor({
  actions,
  events,
  pinnedEvents = [],
  onChange,
  disabled,
  pages,
  popups,
  scripts,
  tags,
  writableTags,
  watchableTags,
  onOpenCode,
  languages = [],
  model3DWidgets = [],
  defaultFocus3DTarget,
}: EventActionsEditorProps) {
  const { t } = useTranslation()
  const [opened, setOpened] = useState<string[]>([])
  const chains = chainsOf(actions, events).filter(
    ({ event, chain }) => chain.length > 0 || pinnedEvents.includes(event) || opened.includes(event),
  )
  const hidden = events.filter((event) => !chains.some((item) => item.event === event))
  const setChain = (event: string, chain: WidgetAction[]) => onChange(replaceEventChain(actions, event, chain))

  return (
    <div className="space-y-1">
      {chains.map(({ event, chain }) => (
        <EventChain
          key={event}
          event={event}
          chain={chain}
          disabled={disabled}
          onChange={(next) => setChain(event, next)}
          pages={pages}
          popups={popups}
          scripts={scripts}
          tags={tags}
          writableTags={writableTags}
          watchableTags={watchableTags}
          onOpenCode={onOpenCode}
          languages={languages}
          model3DWidgets={model3DWidgets}
          defaultFocus3DTarget={defaultFocus3DTarget}
        />
      ))}
      {hidden.length > 0 && (
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild disabled={disabled}>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              aria-label={t('scripts.actions.addEvent')}
              className="h-7 gap-1 px-1.5 text-xs font-normal text-primary hover:bg-primary/5 hover:text-primary"
            >
              <Plus size={13} aria-hidden="true" />
              {t('scripts.actions.addEvent')}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-56 text-xs">
            {hidden.map((event) => (
              <DropdownMenuItem key={event} onSelect={() => setOpened((current) => [...current, event])}>
                <span>{t(`scripts.events.${event}`, event)}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  )
}

function EventChain({
  event,
  chain,
  disabled,
  onChange,
  pages,
  popups,
  scripts,
  tags,
  writableTags,
  watchableTags,
  onOpenCode,
  languages = [],
  model3DWidgets = [],
  defaultFocus3DTarget,
}: {
  event: string
  chain: WidgetAction[]
  disabled?: boolean
  onChange: (chain: WidgetAction[]) => void
} & Pick<
  EventActionsEditorProps,
  | 'pages'
  | 'popups'
  | 'scripts'
  | 'tags'
  | 'writableTags'
  | 'watchableTags'
  | 'onOpenCode'
  | 'languages'
  | 'model3DWidgets'
  | 'defaultFocus3DTarget'
>) {
  const { t } = useTranslation()
  const [dragged, setDragged] = useState<number>()
  const [dropTarget, setDropTarget] = useState<number>()
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(() => new Set())
  const [collapsedSingle, setCollapsedSingle] = useState(false)
  const options = eventOptionsOf(chain)
  const label = t(`scripts.events.${event}`, event)
  const headingId = `event-chain-${event}`

  function add(type: EventActionType) {
    const created = createAction(type, event, chain, {
      target:
        type === 'NAVIGATE_SCREEN'
          ? pages[0]?.id
          : type === 'OPEN_POPUP'
            ? popups.find((popup) => !popup.disabled)?.id
            : type === 'WRITE_TAG'
              ? writableTags[0]?.id
              : type === 'FOCUS_3D'
                ? (defaultFocus3DTarget ?? model3DWidgets[0]?.id)
                : undefined,
      scriptId: scripts[0]?.id,
      locale: languages[0]?.locale,
      scriptFunction: scripts[0] ? parseScriptExports(scripts[0].source).functions[0]?.name : undefined,
    })
    const next = [...chain, created]
    const createdKey = actionKey(created, event, next.length - 1)
    setCollapsedSingle(false)
    setExpandedKeys((prev) => new Set(prev).add(createdKey))
    onChange(next)
  }

  const replace = (index: number, action: WidgetAction) =>
    onChange(chain.map((item, i) => (i === index ? action : item)))
  const drop = (dragEvent: DragEvent, index: number) => {
    dragEvent.preventDefault()
    if (dragged !== undefined) onChange(moveItem(chain, dragged, index))
    endDrag()
  }
  const endDrag = () => {
    setDragged(undefined)
    setDropTarget(undefined)
  }
  const setOptions = (patch: Record<string, unknown>) => onChange(withEventOptions(chain, patch))

  const toggleExpand = (key: string) => {
    if (chain.length === 1) {
      setCollapsedSingle((prev) => !prev)
      return
    }
    setExpandedKeys((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const addActionMenuContent = <ActionTypeMenuContent onSelect={add} />

  return (
    <section aria-labelledby={headingId} className="space-y-1.5 py-1.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <h4 id={headingId} className="truncate text-xs font-medium text-foreground">
            {label}
          </h4>
          {chain.length > 0 && <CountBadge value={chain.length} />}
        </div>
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild disabled={disabled}>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="h-6 shrink-0 gap-1 px-1.5 text-2xs font-normal text-primary hover:bg-primary/5 hover:text-primary"
            >
              <Plus size={12} aria-hidden="true" />
              {t('scripts.actions.addAction')}
            </Button>
          </DropdownMenuTrigger>
          {addActionMenuContent}
        </DropdownMenu>
      </div>

      {chain.length > 0 && (
        <EventOptionsSection
          event={event}
          options={options}
          disabled={disabled}
          watchableTags={watchableTags}
          onChange={setOptions}
        />
      )}

      {chain.length === 0 ? (
        <p className="text-2xs text-muted-foreground">{t('scripts.actions.noActions')}</p>
      ) : (
        <ol className="space-y-0.5" aria-label={t('scripts.actions.chainLabel', { event: label })}>
          {chain.map((action, index) => {
            const key = actionKey(action, event, index)
            const expanded = chain.length === 1 ? !collapsedSingle : expandedKeys.has(key)
            return (
              <EventActionStep
                key={key}
                event={event}
                action={action}
                index={index}
                total={chain.length}
                expanded={expanded}
                disabled={disabled}
                pages={pages}
                popups={popups}
                scripts={scripts}
                tags={tags}
                writableTags={writableTags}
                languages={languages}
                model3DWidgets={model3DWidgets}
                onToggleExpand={() => toggleExpand(key)}
                onReplace={(next) => replace(index, next)}
                onMove={(toIndex) => onChange(moveItem(chain, index, toIndex))}
                onRemove={() => onChange(chain.filter((_, i) => i !== index))}
                dropIndicator={
                  dragged !== undefined && dropTarget === index && dragged !== index
                    ? dragged < index
                      ? 'after'
                      : 'before'
                    : undefined
                }
                onDragStart={() => setDragged(index)}
                onDragEnter={() => setDropTarget(index)}
                onDragEnd={endDrag}
                onDrop={(dragEvent) => drop(dragEvent, index)}
                onOpenCode={onOpenCode}
              />
            )
          })}
        </ol>
      )}
    </section>
  )
}
