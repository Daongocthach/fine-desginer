import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Input } from '@/common/components/ui/input'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/common/components/ui/select'
import { useProjectScreens } from '@/features/screens/hooks'
import { useProjectTags } from '@/features/tags/hooks'
import { tagBelongsToProject } from '@/features/widgets/utils/binding-values.utils'
import {
  findClickScreenAction,
  getWidgetActionName,
  isClickScreenAction,
  WIDGET_ACTION_CLOSE_POPUP,
  WIDGET_ACTION_NAVIGATE_SCREEN,
  WIDGET_ACTION_OPEN_POPUP,
  WIDGET_ACTION_WRITE_TAG,
  WIDGET_EVENT_CLICK,
  type WriteTagActionConfig,
  type WriteTagMode,
} from '@/features/widgets/utils/widget-actions.utils'
import { InspectorToggle } from './InspectorSection'
import { TagPicker } from './TagPicker'
import type { DesignerWidget, WidgetAction } from '@/features/widgets/types'

const NO_ACTION = 'none'
const OPEN_VIEW = 'open-view'
const OPEN_POPUP = 'open-popup'
const CLOSE_POPUP = 'close-popup'
const WRITE_TAG = 'write-tag'
const WRITABLE_ACCESS = new Set(['WRITE', 'READ_WRITE'])

/** "true"/"false" and numbers keep their type; anything else is text. */
function parseWriteValue(text: string): number | boolean | string {
  const trimmed = text.trim()
  if (trimmed === 'true') return true
  if (trimmed === 'false') return false
  const numeric = Number(trimmed)
  return trimmed !== '' && Number.isFinite(numeric) ? numeric : text
}

/** A number, or undefined (no limit) for empty or invalid text. */
function parseOptionalNumber(text: string): number | undefined {
  const trimmed = text.trim()
  const numeric = Number(trimmed)
  return trimmed !== '' && Number.isFinite(numeric) ? numeric : undefined
}

interface WidgetActionsPanelProps {
  projectId?: string
  widget: DesignerWidget
  widgets: DesignerWidget[]
  onChange: (actions: WidgetAction[]) => void
  /** Hide the heading when a surrounding group already shows it. */
  showTitle?: boolean
}

export function WidgetActionsPanel({
  projectId,
  widget,
  widgets,
  onChange,
  showTitle = true,
}: WidgetActionsPanelProps) {
  const { t } = useTranslation()
  const screensQuery = useProjectScreens(projectId)
  const clickAction = findClickScreenAction(widget.actions)
  const actionName = getWidgetActionName(clickAction)
  const pages = (screensQuery.data ?? []).filter((screen) => screen.type === 'PAGE')
  const popups = widgets.filter((item) => item.type.toUpperCase() === 'POPUP')
  const tagsQuery = useProjectTags(projectId)
  const writableTags = useMemo(
    () =>
      (tagsQuery.data ?? []).filter(
        (tag) => tagBelongsToProject(tag, projectId) && WRITABLE_ACCESS.has((tag.access ?? '').toUpperCase()),
      ),
    [projectId, tagsQuery.data],
  )
  const writeConfig = (clickAction?.config ?? {}) as WriteTagActionConfig
  const selectedActionType =
    actionName === WIDGET_ACTION_NAVIGATE_SCREEN
      ? OPEN_VIEW
      : actionName === WIDGET_ACTION_OPEN_POPUP
        ? OPEN_POPUP
        : actionName === WIDGET_ACTION_CLOSE_POPUP
          ? CLOSE_POPUP
          : actionName === WIDGET_ACTION_WRITE_TAG
            ? WRITE_TAG
            : NO_ACTION

  function replaceClickAction(action?: WidgetAction) {
    const otherActions = (widget.actions ?? []).filter((item) => !isClickScreenAction(item))
    onChange(action ? [...otherActions, action] : otherActions)
  }

  function createClickAction(action: string, target?: string, config?: WidgetAction['config']): WidgetAction {
    return {
      ...clickAction,
      event: WIDGET_EVENT_CLICK,
      action,
      type: undefined,
      target,
      config: config ?? (action === actionName ? (clickAction?.config ?? {}) : {}),
    }
  }

  function updateWriteAction(patch: { target?: string; config?: WriteTagActionConfig }) {
    const target = patch.target ?? clickAction?.target ?? writableTags[0]?.id
    if (!target) return
    replaceClickAction(
      createClickAction(WIDGET_ACTION_WRITE_TAG, target, { ...writeConfig, ...patch.config } as WidgetAction['config']),
    )
  }

  function setActionType(value: string) {
    if (value === NO_ACTION) {
      replaceClickAction()
      return
    }
    if (value === WRITE_TAG) {
      const target = actionName === WIDGET_ACTION_WRITE_TAG ? clickAction?.target : writableTags[0]?.id
      replaceClickAction(
        target ? createClickAction(WIDGET_ACTION_WRITE_TAG, target, { mode: 'set', value: 1 }) : undefined,
      )
      return
    }
    if (value === CLOSE_POPUP) {
      replaceClickAction(createClickAction(WIDGET_ACTION_CLOSE_POPUP))
      return
    }
    if (value === OPEN_VIEW) {
      const currentTarget = actionName === WIDGET_ACTION_NAVIGATE_SCREEN ? clickAction?.target : undefined
      const target = currentTarget || pages[0]?.id
      replaceClickAction(target ? createClickAction(WIDGET_ACTION_NAVIGATE_SCREEN, target) : undefined)
      return
    }
    const currentTarget = actionName === WIDGET_ACTION_OPEN_POPUP ? clickAction?.target : undefined
    const target = currentTarget || popups.find((popup) => popup.id !== widget.id)?.id
    replaceClickAction(target ? createClickAction(WIDGET_ACTION_OPEN_POPUP, target) : undefined)
  }

  function setTarget(target: string) {
    if (selectedActionType === OPEN_VIEW) {
      replaceClickAction(createClickAction(WIDGET_ACTION_NAVIGATE_SCREEN, target))
    } else if (selectedActionType === OPEN_POPUP) {
      replaceClickAction(createClickAction(WIDGET_ACTION_OPEN_POPUP, target))
    }
  }

  return (
    <section className="space-y-3">
      {showTitle && (
        <h3 className="border-b border-border pb-2 font-semibold text-foreground">
          {t('designer.properties.actions')}
        </h3>
      )}

      <Select value={selectedActionType} onValueChange={setActionType} disabled={!projectId}>
        <SelectTrigger label={t('designer.properties.onClick')} className="h-8 text-xs">
          <SelectValue placeholder={t('designer.actionsPanel.selectActionType')} />
        </SelectTrigger>
        <SelectContent className="text-xs">
          <SelectItem value={NO_ACTION}>{t('designer.properties.noAction')}</SelectItem>
          <SelectGroup>
            <SelectLabel>{t('designer.actionsPanel.navigationGroup')}</SelectLabel>
            <SelectItem value={OPEN_VIEW} disabled={screensQuery.isLoading || pages.length === 0}>
              {t('designer.actionsPanel.openView')}
            </SelectItem>
          </SelectGroup>
          <SelectGroup>
            <SelectLabel>{t('designer.actionsPanel.popupGroup')}</SelectLabel>
            <SelectItem value={OPEN_POPUP} disabled={!popups.some((popup) => popup.id !== widget.id)}>
              {t('designer.actionsPanel.openPopup')}
            </SelectItem>
            <SelectItem value={CLOSE_POPUP}>{t('designer.actionsPanel.closePopup')}</SelectItem>
          </SelectGroup>
          <SelectGroup>
            <SelectLabel>{t('designer.actionsPanel.dataGroup')}</SelectLabel>
            <SelectItem value={WRITE_TAG} disabled={writableTags.length === 0}>
              {t('designer.actionsPanel.writeTag')}
            </SelectItem>
          </SelectGroup>
        </SelectContent>
      </Select>

      {selectedActionType === OPEN_VIEW && (
        <Select value={clickAction?.target ?? ''} onValueChange={setTarget} disabled={screensQuery.isLoading}>
          <SelectTrigger label={t('designer.actionsPanel.targetView')} className="h-8 text-xs">
            <SelectValue placeholder={t('designer.properties.selectTargetScreen')} />
          </SelectTrigger>
          <SelectContent className="text-xs">
            {pages.map((screen) => (
              <SelectItem key={screen.id} value={screen.id}>
                {screen.id === widget.screenId
                  ? t('designer.actionsPanel.currentScreenOption', { name: screen.name })
                  : screen.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}

      {selectedActionType === OPEN_POPUP && (
        <Select value={clickAction?.target ?? ''} onValueChange={setTarget}>
          <SelectTrigger label={t('designer.actionsPanel.targetPopup')} className="h-8 text-xs">
            <SelectValue placeholder={t('designer.actionsPanel.selectTargetPopup')} />
          </SelectTrigger>
          <SelectContent className="text-xs">
            {popups.map((popup) => (
              <SelectItem key={popup.id} value={popup.id} disabled={popup.id === widget.id}>
                {popup.name || (typeof popup.config.title === 'string' ? popup.config.title : popup.id)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}

      {selectedActionType === WRITE_TAG && (
        <div className="space-y-2">
          <TagPicker
            tags={writableTags}
            value={clickAction?.target ?? undefined}
            onChange={(tagId) => updateWriteAction({ target: tagId })}
            onClear={() => updateWriteAction({ target: undefined })}
            label={t('designer.actionsPanel.writeTarget')}
          />
          <Select
            value={writeConfig.mode ?? 'set'}
            onValueChange={(mode) =>
              updateWriteAction({
                // Limits only apply to increments; hidden limits must not reject other writes on the server.
                config: {
                  mode: mode as WriteTagMode,
                  ...(mode === 'increment' ? {} : { min: undefined, max: undefined }),
                },
              })
            }
          >
            <SelectTrigger label={t('designer.actionsPanel.writeMode')} className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="text-xs">
              <SelectItem value="set">{t('designer.actionsPanel.writeModeSet')}</SelectItem>
              <SelectItem value="toggle">{t('designer.actionsPanel.writeModeToggle')}</SelectItem>
              <SelectItem value="increment">{t('designer.actionsPanel.writeModeIncrement')}</SelectItem>
            </SelectContent>
          </Select>
          {(writeConfig.mode ?? 'set') !== 'toggle' && (
            <Input
              key={`${clickAction?.target}:${writeConfig.mode}`}
              label={
                writeConfig.mode === 'increment'
                  ? t('designer.actionsPanel.writeStep')
                  : t('designer.actionsPanel.writeValue')
              }
              defaultValue={writeConfig.value === undefined ? '' : String(writeConfig.value)}
              onBlur={(event) => updateWriteAction({ config: { value: parseWriteValue(event.target.value) } })}
              className="h-8 text-xs"
            />
          )}
          {writeConfig.mode === 'increment' && (
            <div className="grid grid-cols-2 gap-2">
              {(['min', 'max'] as const).map((key) => (
                <Input
                  key={`${clickAction?.target}:${key}:${String(writeConfig[key] ?? '')}`}
                  label={key === 'min' ? t('designer.actionsPanel.writeMin') : t('designer.actionsPanel.writeMax')}
                  inputMode="decimal"
                  defaultValue={writeConfig[key] === undefined ? '' : String(writeConfig[key])}
                  onBlur={(event) => updateWriteAction({ config: { [key]: parseOptionalNumber(event.target.value) } })}
                  className="h-8 text-xs"
                />
              ))}
            </div>
          )}
          <InspectorToggle
            label={t('designer.actionsPanel.writeConfirm')}
            value={writeConfig.confirm === true}
            onChange={(confirm) => updateWriteAction({ config: { confirm } })}
          />
          {writeConfig.confirm === true && (
            <Input
              key={`${clickAction?.target}:confirmMessage`}
              label={t('designer.actionsPanel.writeConfirmMessage')}
              defaultValue={writeConfig.confirmMessage ?? ''}
              onBlur={(event) =>
                updateWriteAction({ config: { confirmMessage: event.target.value.trim() || undefined } })
              }
              className="h-8 text-xs"
            />
          )}
          <p className="text-[11px] text-muted-foreground">{t('designer.actionsPanel.writeHint')}</p>
        </div>
      )}
      {selectedActionType === WRITE_TAG && writableTags.length === 0 && (
        <p className="text-[11px] text-muted-foreground">{t('designer.actionsPanel.noWritableTags')}</p>
      )}

      {selectedActionType === OPEN_POPUP && popups.length === 0 && (
        <p className="text-[11px] text-muted-foreground">{t('designer.actionsPanel.noPopupsHint')}</p>
      )}
      {screensQuery.isError && (
        <p role="alert" className="text-[11px] text-destructive">
          {t('designer.properties.loadScreensError')}
        </p>
      )}
    </section>
  )
}
