import { ChevronDown, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import type { CodeAsset, CodeUsage } from '../types'
import { usageLabel } from '../utils/code-editor.utils'

interface CodeEditorHeaderProps {
  name: string
  onNameChange: (value: string) => void
  kind: CodeAsset['kind']
  canEdit: boolean
  pending: boolean
  dirty: boolean
  revision?: number
  usages: CodeUsage[]
  /** Deleting is offered in the Actions menu only for saved assets the user can edit. */
  canDelete: boolean
  confirmDelete: boolean
  onDelete: () => void
  wordWrap: boolean
  onWordWrapChange: (value: boolean) => void
  showMinimap: boolean
  onMinimapChange: (value: boolean) => void
  editorTheme: 'light' | 'vs-dark'
  onThemeChange: (value: 'light' | 'vs-dark') => void
  showHelp: boolean
  onHelpChange: (value: boolean) => void
  isFullscreen: boolean
  onFullscreenChange: (value: boolean) => void
  onFormat: () => Promise<void>
}

/** Toolbar row under the dialog bar: file name (editable) and status on the left, Actions menu on the right. */
export function CodeEditorHeader({
  name,
  onNameChange,
  kind,
  canEdit,
  pending,
  dirty,
  revision,
  usages,
  canDelete,
  confirmDelete,
  onDelete,
  wordWrap,
  onWordWrapChange,
  showMinimap,
  onMinimapChange,
  editorTheme,
  onThemeChange,
  showHelp,
  onHelpChange,
  isFullscreen,
  onFullscreenChange,
  onFormat,
}: CodeEditorHeaderProps) {
  const { t } = useTranslation()
  return (
    <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-background px-4">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <Input
          id="code-file-name"
          aria-label={t('codeEditor.fileName')}
          value={name}
          maxLength={150}
          onChange={(event) => onNameChange(event.target.value)}
          disabled={!canEdit || pending}
          className="h-8 w-full font-mono text-xs font-medium"
          containerClassName="min-w-28 max-w-72 flex-1"
          placeholder={kind === 'HTML' ? 'widget.html' : 'handler.js'}
        />
        <span className="hidden shrink-0 text-2xs text-muted-foreground sm:inline">
          {kind === 'HTML' ? 'HTML / CSS' : 'JavaScript'}
        </span>
        <span role="status" className={`shrink-0 text-2xs ${dirty ? 'text-warning' : 'text-muted-foreground'}`}>
          {dirty ? t('codeEditor.unsavedBadge') : t('codeEditor.savedBadge')}
        </span>
        {revision !== undefined && (
          <span className="hidden font-mono text-3xs text-muted-foreground lg:inline">r{revision}</span>
        )}
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="sm" className="shrink-0">
            {t('common.actions')}
            <ChevronDown size={14} aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuItem disabled={!canEdit || pending} onSelect={() => void onFormat()}>
            {t('codeEditor.format')}
            <span className="ml-auto text-3xs text-muted-foreground">⇧⌥F</span>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuCheckboxItem checked={wordWrap} onCheckedChange={onWordWrapChange}>
            {t('codeEditor.wordWrapShort')}
          </DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem checked={showMinimap} onCheckedChange={onMinimapChange}>
            {t('codeEditor.minimapShort')}
          </DropdownMenuCheckboxItem>
          <DropdownMenuItem onSelect={() => onThemeChange(editorTheme === 'vs-dark' ? 'light' : 'vs-dark')}>
            {editorTheme === 'vs-dark' ? t('codeEditor.themeLight') : t('codeEditor.themeDark')}
          </DropdownMenuItem>
          <DropdownMenuCheckboxItem checked={showHelp} onCheckedChange={onHelpChange}>
            {t('codeEditor.help')}
          </DropdownMenuCheckboxItem>
          <DropdownMenuItem onSelect={() => onFullscreenChange(!isFullscreen)}>
            {isFullscreen ? t('codeEditor.exitFullscreen') : t('codeEditor.fullscreen')}
          </DropdownMenuItem>
          {usages.length > 0 && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>{t('codeEditor.linkedWidgets', { count: usages.length })}</DropdownMenuLabel>
              {usages.map((usage, index) => (
                <DropdownMenuItem
                  key={`${usage.widgetId ?? usage.handlerId ?? ''}:${index}`}
                  className="flex-col items-start gap-0.5"
                >
                  <span className="max-w-full break-words">{usageLabel(usage, t)}</span>
                  <span className="text-3xs text-muted-foreground">
                    {usage.screenName
                      ? t('codeEditor.usageScreen', { name: usage.screenName })
                      : t('scripts.usage.startup')}
                    {usage.event ? ` · ${t(`scripts.events.${usage.event}`, usage.event)}` : ''}
                  </span>
                </DropdownMenuItem>
              ))}
            </>
          )}
          {canDelete && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                disabled={pending}
                onSelect={onDelete}
                className="text-destructive focus:bg-destructive/10 focus:text-destructive"
              >
                <Trash2 size={14} aria-hidden="true" />
                {confirmDelete ? t('codeEditor.confirmDelete') : t('codeEditor.delete')}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
