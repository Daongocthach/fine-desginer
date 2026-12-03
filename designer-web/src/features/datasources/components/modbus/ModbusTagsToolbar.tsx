import { useTranslation } from 'react-i18next'
import { Plus, Save, Search } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/common/components/ui/toggle-group'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { MODBUS_AREAS, type ModbusArea } from '../../constants/modbus.constants'
import type { AreaFilter } from './ModbusManagerDialog.utils'

interface ModbusTagsToolbarProps {
  hasRows: boolean
  search: string
  onSearchChange: (search: string) => void
  areaFilter: AreaFilter
  onAreaFilterChange: (filter: AreaFilter) => void
  areaCounts: Record<ModbusArea, number>
  canEdit: boolean
  unsavedCount: number
  savingAll: boolean
  onSaveAll: () => void
  onAddRow: () => void
}

/** Search, area filter, "save all" and "add tag". */
export function ModbusTagsToolbar({
  hasRows,
  search,
  onSearchChange,
  areaFilter,
  onAreaFilterChange,
  areaCounts,
  canEdit,
  unsavedCount,
  savingAll,
  onSaveAll,
  onAddRow,
}: ModbusTagsToolbarProps) {
  const { t } = useTranslation()
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-2 px-6 py-3">
      {hasRows && (
        <>
          <Input
            aria-label={t('modbus.manager.search')}
            placeholder={t('modbus.manager.search')}
            startIcon={<Search className="size-4 text-muted-foreground" aria-hidden="true" />}
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            containerClassName="w-64"
          />
          <ToggleGroup
            type="single"
            value={areaFilter}
            onValueChange={(next) => next && onAreaFilterChange(next as AreaFilter)}
            aria-label={t('modbus.manager.filterArea')}
            className="h-9 gap-0.5 rounded-xl bg-muted/60 p-1"
          >
            {(['ALL', ...MODBUS_AREAS] as const).map((item) => {
              if (item !== 'ALL' && areaCounts[item] === 0) return null
              return (
                <SimpleTooltip key={item} content={item === 'ALL' ? undefined : t(`modbus.areas.${item}`)}>
                  <ToggleGroupItem
                    value={item}
                    className="h-7 min-w-0 px-2.5 text-xs font-medium text-muted-foreground hover:bg-transparent hover:text-foreground data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-xs"
                  >
                    {item === 'ALL' ? t('modbus.manager.filterAll') : <span className="font-mono">{item}</span>}
                  </ToggleGroupItem>
                </SimpleTooltip>
              )
            })}
          </ToggleGroup>
        </>
      )}
      {canEdit && (
        <div className="ml-auto flex items-center gap-2">
          {unsavedCount > 0 && (
            <Button type="button" variant="outline" onClick={() => onSaveAll()} disabled={savingAll}>
              <Save className="size-4" aria-hidden="true" />
              {savingAll ? t('common.saving') : t('modbus.manager.saveAll', { count: unsavedCount })}
            </Button>
          )}
          <Button type="button" onClick={onAddRow}>
            <Plus className="size-4" aria-hidden="true" />
            {t('modbus.manager.addTag')}
          </Button>
        </div>
      )}
    </div>
  )
}
