import { MoreVertical, Settings2, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { Label } from '@/common/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/common/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'

interface RuntimeQueryToolbarProps {
  maxRows: number
  history: string[]
  onMaxRowsChange: (value: number) => void
  onSelectHistory: (sql: string) => void
  onClearHistory: () => void
}

/** Secondary query-tool row: history and the optional row-limit setting (in a popover). Run lives in the dialog bar. */
export function RuntimeQueryToolbar({
  maxRows,
  history,
  onMaxRowsChange,
  onSelectHistory,
  onClearHistory,
}: RuntimeQueryToolbarProps) {
  const { t } = useTranslation()
  return (
    <div className="flex items-center gap-1">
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

      <Popover>
        <PopoverTrigger asChild>
          <Button type="button" variant="outline" size="icon-sm" aria-label={t('nav.settings')}>
            <Settings2 className="size-4" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-80 space-y-3 p-3">
          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-muted-foreground">{t('runtime.sqlTool.maxRows')}</Label>
            <Select value={String(maxRows)} onValueChange={(val) => onMaxRowsChange(Number(val))}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="100">100</SelectItem>
                <SelectItem value="500">500</SelectItem>
                <SelectItem value="1000">1000</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  )
}
