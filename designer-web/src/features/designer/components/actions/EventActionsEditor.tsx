import { useState, type DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowDown, ArrowUp, GripVertical, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { NumberInput } from '@/common/components/ui/number-input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import type { CodeAsset } from '@/features/project-code/types'
import { parseScriptExports } from '@/features/project-code/utils/script-exports'
import type { WidgetAction } from '@/features/widgets/types'
import {
  ACTION_TYPES,
  actionKeyName,
  actionTypeOf,
  DEFAULT_KEY_NAME,
  DEFAULT_VALUE_CHANGE_DEBOUNCE_MS,
  eventOptionsOf,
  isConfirmableEvent,
  MIN_TIMER_INTERVAL_MS,
  type EventActionType,
} from '@/features/widgets/utils/event-actions.utils'
import {
  actionKey,
  chainsOf,
  createAction,
  moveItem,
  replaceEventChain,
  withEventOptions,
} from '../../utils/event-actions-editor.utils'
import type { TagOption } from '../../utils/tag-picker.utils'
import { RunScriptActionForm, TagListField, TargetSelect, WriteTagActionForm } from './ActionForms'
import { EventConfirmField } from './EventConfirmField'
import { KeyNameField } from './KeyNameField'
import { PopupParamsForm } from './PopupParamsForm'
import { NotifyActionForm, RepeatIntervalField, SetLanguageActionForm, type LanguageOption } from './ScadaActionForms'
import type { DesignerWidget } from '@/features/widgets/types'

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
  /** Widgets of the screen: OPEN_POPUP then offers the popup's tag parameters. */
  screenWidgets?: readonly DesignerWidget[]
  /** Project languages (SET_LANGUAGE targets). */
  languages?: readonly LanguageOption[]
}

/**
 * Ordered action chains per event. Every event shows its actions in run
 * order; they are reordered by drag and drop or the up/down buttons, and the
 * saved `sortOrder` follows the shown order.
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
  screenWidgets,
  languages = [],
}: EventActionsEditorProps) {
  const { t } = useTranslation()
  const [opened, setOpened] = useState<string[]>([])
  const chains = chainsOf(actions, events).filter(
    ({ event, chain }) => chain.length > 0 || pinnedEvents.includes(event) || opened.includes(event),
  )
  const hidden = events.filter((event) => !chains.some((item) => item.event === event))
  const setChain = (event: string, chain: WidgetAction[]) => onChange(replaceEventChain(actions, event, chain))

  return (
    <div className="space-y-3">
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
          screenWidgets={screenWidgets}
          languages={languages}
        />
      ))}
      {hidden.length > 0 && (
        <Select value="" onValueChange={(event) => setOpened((current) => [...current, event])} disabled={disabled}>
          <SelectTrigger aria-label={t('scripts.actions.addEvent')} className="h-8 text-xs">
            <SelectValue placeholder={t('scripts.actions.addEvent')} />
          </SelectTrigger>
          <SelectContent className="text-xs">
            {hidden.map((event) => (
              <SelectItem key={event} value={event}>
                {t(`scripts.events.${event}`, event)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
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
  screenWidgets,
  languages = [],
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
  | 'screenWidgets'
  | 'languages'
>) {
  const { t } = useTranslation()
  const [dragged, setDragged] = useState<number>()
  const options = eventOptionsOf(chain)
  const label = t(`scripts.events.${event}`, event)
  const headingId = `event-chain-${event}`

  function add(type: EventActionType) {
    onChange([
      ...chain,
      createAction(type, event, chain, {
        target:
          type === 'NAVIGATE_SCREEN'
            ? pages[0]?.id
            : type === 'OPEN_POPUP'
              ? popups.find((popup) => !popup.disabled)?.id
              : type === 'WRITE_TAG'
                ? writableTags[0]?.id
                : undefined,
        scriptId: scripts[0]?.id,
        locale: languages[0]?.locale,
        scriptFunction: scripts[0] ? parseScriptExports(scripts[0].source).functions[0]?.name : undefined,
      }),
    ])
  }
  const replace = (index: number, action: WidgetAction) =>
    onChange(chain.map((item, i) => (i === index ? action : item)))
  const drop = (event: DragEvent, index: number) => {
    event.preventDefault()
    if (dragged !== undefined) onChange(moveItem(chain, dragged, index))
    setDragged(undefined)
  }
  const setOptions = (patch: Record<string, unknown>) => onChange(withEventOptions(chain, patch))

  return (
    <section aria-labelledby={headingId} className="space-y-2 rounded-lg border border-border/70 bg-muted/20 p-2">
      <div className="flex items-center justify-between gap-2">
        <h4 id={headingId} className="text-xs font-semibold text-foreground">
          {label}
        </h4>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="xs" disabled={disabled} className="gap-1">
              <Plus size={13} />
              {t('scripts.actions.addAction')}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="text-xs">
            {ACTION_TYPES.map((type) => (
              <DropdownMenuItem key={type} onSelect={() => add(type)}>
                {t(`scripts.actionTypes.${type}`)}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {event === 'VALUE_CHANGE' && chain.length > 0 && (
        <div className="space-y-2">
          {watchableTags && (
            <TagListField
              label={t('scripts.actions.watchTags')}
              hint={t('scripts.actions.watchTagsHint')}
              tags={watchableTags}
              value={options.tagIds ?? []}
              onChange={(ids) => setOptions({ tagIds: ids.length ? ids : undefined })}
            />
          )}
          <NumberInput
            label={t('scripts.actions.debounce')}
            value={options.debounceMs ?? DEFAULT_VALUE_CHANGE_DEBOUNCE_MS}
            min={0}
            max={60000}
            step={50}
            onValueChange={(value) => setOptions({ debounceMs: value })}
            className="h-8 text-xs"
          />
        </div>
      )}
      {event === 'TIMER' && chain.length > 0 && (
        <NumberInput
          label={t('scripts.actions.interval')}
          value={options.intervalMs ?? MIN_TIMER_INTERVAL_MS}
          min={MIN_TIMER_INTERVAL_MS}
          max={24 * 60 * 60 * 1000}
          step={500}
          onValueChange={(value) => setOptions({ intervalMs: Math.max(MIN_TIMER_INTERVAL_MS, value) })}
          className="h-8 text-xs"
        />
      )}
      {event === 'WHILE_PRESSED' && chain.length > 0 && (
        <RepeatIntervalField intervalMs={options.intervalMs} onChange={(intervalMs) => setOptions({ intervalMs })} />
      )}
      {isConfirmableEvent(event) && chain.length > 0 && (
        <EventConfirmField
          confirm={options.confirm}
          disabled={disabled}
          onChange={(confirm) => setOptions({ confirm })}
        />
      )}
      {chain.length === 0 ? (
        <p className="text-2xs text-muted-foreground">{t('scripts.actions.emptyChain')}</p>
      ) : (
        <ol className="space-y-2" aria-label={t('scripts.actions.chainLabel', { event: label })}>
          {chain.map((action, index) => {
            const type = actionTypeOf(action)
            return (
              <li
                key={actionKey(action, event, index)}
                draggable={!disabled}
                onDragStart={() => setDragged(index)}
                onDragOver={(dragEvent) => dragEvent.preventDefault()}
                onDrop={(dropEvent) => drop(dropEvent, index)}
                className="space-y-2 rounded-lg border border-border bg-background p-2"
                aria-label={t('scripts.actions.step', {
                  index: index + 1,
                  type: t(`scripts.actionTypes.${type}`, type),
                })}
              >
                <div className="flex items-center gap-1">
                  <GripVertical size={14} className="shrink-0 cursor-grab text-muted-foreground" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate text-xs font-medium">
                    {index + 1}.{' '}
                    {event === 'KEY' &&
                      `${t('scripts.actions.onKey', { key: actionKeyName(action) ?? DEFAULT_KEY_NAME })}: `}
                    {t(`scripts.actionTypes.${type}`, type)}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    disabled={disabled || index === 0}
                    aria-label={t('scripts.actions.moveUp')}
                    onClick={() => onChange(moveItem(chain, index, index - 1))}
                  >
                    <ArrowUp size={13} />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    disabled={disabled || index === chain.length - 1}
                    aria-label={t('scripts.actions.moveDown')}
                    onClick={() => onChange(moveItem(chain, index, index + 1))}
                  >
                    <ArrowDown size={13} />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    disabled={disabled}
                    aria-label={t('scripts.actions.remove')}
                    onClick={() => onChange(chain.filter((_, i) => i !== index))}
                  >
                    <Trash2 size={13} />
                  </Button>
                </div>
                {event === 'KEY' && (
                  <KeyNameField action={action} disabled={disabled} onChange={(next) => replace(index, next)} />
                )}
                {type === 'NAVIGATE_SCREEN' && (
                  <TargetSelect
                    label={t('designer.actionsPanel.targetView')}
                    placeholder={t('designer.properties.selectTargetScreen')}
                    value={action.target}
                    options={pages}
                    onChange={(target) => replace(index, { ...action, target })}
                  />
                )}
                {type === 'OPEN_POPUP' && (
                  <>
                    <TargetSelect
                      label={t('designer.actionsPanel.targetPopup')}
                      placeholder={t('designer.actionsPanel.selectTargetPopup')}
                      value={action.target}
                      options={popups}
                      onChange={(target) => replace(index, { ...action, target })}
                    />
                    {popups.length === 0 && (
                      <p className="text-2xs text-muted-foreground">{t('designer.actionsPanel.noPopupsHint')}</p>
                    )}
                    {screenWidgets && (
                      <PopupParamsForm
                        action={action}
                        screenWidgets={screenWidgets}
                        tags={tags}
                        onChange={(next) => replace(index, next)}
                      />
                    )}
                  </>
                )}
                {type === 'WRITE_TAG' && (
                  <WriteTagActionForm
                    action={action}
                    writableTags={writableTags}
                    onChange={(next) => replace(index, next)}
                  />
                )}
                {type === 'NOTIFY' && <NotifyActionForm action={action} onChange={(next) => replace(index, next)} />}
                {type === 'SET_LANGUAGE' && (
                  <SetLanguageActionForm
                    action={action}
                    languages={languages}
                    onChange={(next) => replace(index, next)}
                  />
                )}
                {type === 'ACK_ALARMS' && (
                  <p className="text-2xs leading-relaxed text-muted-foreground">{t('scripts.actions.ackAlarmsHint')}</p>
                )}
                {type === 'RUN_SCRIPT' && (
                  <RunScriptActionForm
                    action={action}
                    scripts={scripts}
                    tags={tags}
                    writableTags={writableTags}
                    onChange={(next) => replace(index, next)}
                    onOpenCode={onOpenCode}
                  />
                )}
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
