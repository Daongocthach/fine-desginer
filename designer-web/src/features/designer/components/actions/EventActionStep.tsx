import { useRef, type DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowDown, ArrowUp, ChevronRight, GripVertical, MoreHorizontal, Trash2 } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import type { CodeAsset } from '@/features/project-code/types'
import type { WidgetAction } from '@/features/widgets/types'
import { actionKeyName, actionTypeOf, DEFAULT_KEY_NAME } from '@/features/widgets/utils/event-actions.utils'
import { cn } from '@/utils/cn'
import type { TagOption } from '../../utils/tag-picker.utils'
import { TargetSelect, WriteTagActionForm } from './ActionForms'
import { RunScriptActionForm } from './RunScriptActionForm'
import { summarizeAction, type Model3DTargetOption } from './event-action-meta.utils'
import { ActionTypeIcon } from './EventChainParts'
import { KeyNameField } from './KeyNameField'
import { PopupParamsForm } from './PopupParamsForm'
import { NotifyActionForm, SetLanguageActionForm, type LanguageOption } from './ScadaActionForms'
import { Focus3DActionForm } from './Focus3DActionForm'
import { InspectorIconButton } from '../inspector/InspectorButtons'

interface EventActionStepProps {
  event: string
  action: WidgetAction
  index: number
  total: number
  expanded: boolean
  disabled?: boolean
  pages: ReadonlyArray<{ id: string; name: string }>
  popups: ReadonlyArray<{ id: string; name: string; disabled?: boolean }>
  scripts: readonly CodeAsset[]
  tags: readonly TagOption[]
  writableTags: readonly TagOption[]
  languages: readonly LanguageOption[]
  model3DWidgets: readonly Model3DTargetOption[]
  onToggleExpand: () => void
  onReplace: (action: WidgetAction) => void
  onMove: (toIndex: number) => void
  onRemove: () => void
  /** Where the dragged step would land, relative to this one. */
  dropIndicator?: 'before' | 'after'
  onDragStart: () => void
  onDragEnter: () => void
  onDragEnd: () => void
  onDrop: (event: DragEvent) => void
  onOpenCode?: (assetId?: string) => void
}

export function EventActionStep({
  event,
  action,
  index,
  total,
  expanded,
  disabled,
  pages,
  popups,
  scripts,
  tags,
  writableTags,
  languages,
  model3DWidgets,
  onToggleExpand,
  onReplace,
  onMove,
  onRemove,
  dropIndicator,
  onDragStart,
  onDragEnter,
  onDragEnd,
  onDrop,
  onOpenCode,
}: EventActionStepProps) {
  const { t } = useTranslation()
  const rowRef = useRef<HTMLLIElement>(null)
  const type = actionTypeOf(action)
  const summary = summarizeAction(action, {
    pages,
    popups,
    tags,
    scripts,
    model3DWidgets,
    homeLabel: t('scripts.actions.focus3dModeHome'),
  })
  const typeLabel = t(`scripts.actionTypes.${type}`, type)

  return (
    <li
      ref={rowRef}
      onDragOver={(dragEvent) => dragEvent.preventDefault()}
      onDragEnter={onDragEnter}
      onDrop={onDrop}
      aria-label={t('scripts.actions.step', { index: index + 1, type: typeLabel })}
      className={cn(
        'group relative border-b border-border/40 py-1 first:pt-0 last:border-b-0 last:pb-0',
        dropIndicator === 'before' &&
          'before:absolute before:inset-x-0 before:-top-px before:h-0.5 before:rounded-full before:bg-primary',
        dropIndicator === 'after' &&
          'after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:rounded-full after:bg-primary',
      )}
    >
      <div className="flex items-center gap-1 rounded-md px-0.5 py-0.5 transition-colors hover:bg-accent/50">
        <SimpleTooltip content={t('scripts.actions.drag')}>
          <span
            draggable={!disabled}
            onDragStart={(dragEvent) => {
              dragEvent.dataTransfer.effectAllowed = 'move'
              if (rowRef.current) dragEvent.dataTransfer.setDragImage(rowRef.current, 12, 12)
              onDragStart()
            }}
            onDragEnd={onDragEnd}
            aria-hidden="true"
            className={cn(
              'flex h-6 w-3.5 shrink-0 items-center justify-center text-muted-foreground/50 transition-colors',
              disabled ? 'cursor-default' : 'cursor-grab hover:text-foreground active:cursor-grabbing',
            )}
          >
            <GripVertical size={12} />
          </span>
        </SimpleTooltip>
        <span className="w-4 shrink-0 text-2xs font-medium tabular-nums text-muted-foreground" aria-hidden="true">
          {index + 1}.
        </span>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          aria-expanded={expanded}
          onClick={onToggleExpand}
          className="h-6 min-w-0 flex-1 justify-start gap-1.5 px-1 text-left font-normal hover:bg-transparent active:scale-100"
        >
          <ActionTypeIcon type={type} />
          <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">
            {event === 'KEY' && `${t('scripts.actions.onKey', { key: actionKeyName(action) ?? DEFAULT_KEY_NAME })}: `}
            {typeLabel}
            {!expanded && summary && <span className="ml-1.5 font-normal text-muted-foreground">· {summary}</span>}
          </span>
          <ChevronRight
            size={12}
            aria-hidden="true"
            className={cn('shrink-0 text-muted-foreground transition-transform duration-150', expanded && 'rotate-90')}
          />
        </Button>

        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild disabled={disabled}>
            <InspectorIconButton
              type="button"
              aria-label={t('scripts.actions.moreActions')}
              className="opacity-60 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100"
            >
              <MoreHorizontal size={13} />
            </InspectorIconButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-40 text-xs">
            <DropdownMenuItem disabled={index === 0} onSelect={() => onMove(index - 1)} className="gap-2">
              <ArrowUp size={13} aria-hidden="true" />
              {t('scripts.actions.moveUp')}
            </DropdownMenuItem>
            <DropdownMenuItem disabled={index === total - 1} onSelect={() => onMove(index + 1)} className="gap-2">
              <ArrowDown size={13} aria-hidden="true" />
              {t('scripts.actions.moveDown')}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onRemove} className="gap-2 text-destructive focus:text-destructive">
              <Trash2 size={13} aria-hidden="true" />
              {t('scripts.actions.remove')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {expanded && (
        <div className="space-y-2 pb-2 pl-5 pr-1 pt-1.5">
          {event === 'KEY' && <KeyNameField action={action} disabled={disabled} onChange={onReplace} />}
          {type === 'NAVIGATE_SCREEN' && (
            <TargetSelect
              label={t('designer.actionsPanel.targetView')}
              placeholder={t('designer.properties.selectTargetScreen')}
              value={action.target}
              options={pages}
              onChange={(target) => onReplace({ ...action, target })}
            />
          )}
          {type === 'OPEN_POPUP' && (
            <>
              <TargetSelect
                label={t('designer.actionsPanel.targetPopup')}
                placeholder={t('designer.actionsPanel.selectTargetPopup')}
                value={action.target}
                options={popups}
                onChange={(target) => onReplace({ ...action, target })}
              />
              {popups.length === 0 && (
                <p className="text-2xs text-muted-foreground">{t('designer.actionsPanel.noPopupsHint')}</p>
              )}
              <PopupParamsForm action={action} tags={tags} onChange={onReplace} />
            </>
          )}
          {type === 'WRITE_TAG' && (
            <WriteTagActionForm action={action} writableTags={writableTags} onChange={onReplace} />
          )}
          {type === 'NOTIFY' && <NotifyActionForm action={action} onChange={onReplace} />}
          {type === 'SET_LANGUAGE' && (
            <SetLanguageActionForm action={action} languages={languages} onChange={onReplace} />
          )}
          {type === 'FOCUS_3D' && (
            <Focus3DActionForm
              event={event}
              action={action}
              model3DWidgets={model3DWidgets}
              disabled={disabled}
              onChange={onReplace}
            />
          )}
          {type === 'RUN_SCRIPT' && (
            <RunScriptActionForm
              action={action}
              scripts={scripts}
              tags={tags}
              writableTags={writableTags}
              onChange={onReplace}
              onOpenCode={onOpenCode}
            />
          )}
        </div>
      )}
    </li>
  )
}
