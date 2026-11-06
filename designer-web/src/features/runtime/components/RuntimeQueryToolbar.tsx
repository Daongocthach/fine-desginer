import { MoreVertical, Play } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Spinner } from '@/common/components/ui/spinner'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { Trash2 } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'

interface RuntimeQueryToolbarProps {
  running: boolean
  maxRows: number
  history: string[]
  onRun: () => void
  onMaxRowsChange: (value: number) => void
  onSelectHistory: (sql: string) => void
  onClearHistory: () => void
}

export function RuntimeQueryToolbar({
  running,
  maxRows,
  history,
  onRun,
  onMaxRowsChange,
  onSelectHistory,
  onClearHistory,
}: RuntimeQueryToolbarProps) {
  const { t } = useTranslation()
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-end gap-3 px-4 py-3 sm:px-6">
      <Button
        type="button"
        size="sm"
        variant="default"
        disabled={running}
        onClick={onRun}
        className="h-9 gap-2 px-4 text-sm font-semibold"
      >
        {running ? <Spinner className="size-3.5" /> : <Play className="size-3.5 fill-current" />}
        <span>{t('runtime.sqlTool.run')}</span>
        <span className="text-3xs opacity-80 hidden sm:inline">(Ctrl+Enter)</span>
      </Button>

      {/* Max Rows Select */}
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <span className="text-xs hidden sm:inline">{t('runtime.sqlTool.maxRows')}:</span>
        <Select value={String(maxRows)} onValueChange={(val) => onMaxRowsChange(Number(val))}>
          <SelectTrigger className="h-9 w-24 text-sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="100">100</SelectItem>
            <SelectItem value="500">500</SelectItem>
            <SelectItem value="1000">1000</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* History Dropdown */}
      <DropdownMenu>
        <SimpleTooltip content={t('runtime.sqlTool.history')}>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="icon-sm" aria-label={t('runtime.sqlTool.history')}>
              <MoreVertical className="size-4" />
            </Button>
          </DropdownMenuTrigger>
        </SimpleTooltip>
        <DropdownMenuContent align="end" className="w-80 max-h-72 overflow-y-auto">
          {history.length === 0 ? (
            <div className="p-3 text-center text-xs text-muted-foreground italic">{t('runtime.sqlTool.noHistory')}</div>
          ) : (
            <>
              {history.map((item, idx) => (
                <DropdownMenuItem
                  key={idx}
                  onClick={() => onSelectHistory(item)}
                  className="font-mono text-2xs truncate"
                  title={item}
                >
                  <span className="truncate">{item.replace(/\s+/g, ' ')}</span>
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onClearHistory} className="text-destructive focus:text-destructive text-2xs">
                <Trash2 className="size-3 mr-2" />
                {t('runtime.sqlTool.clearHistory')}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
