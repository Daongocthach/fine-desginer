import { useTranslation } from 'react-i18next'
import { Label } from '@/common/components/ui/label'
import { ToggleGroup, ToggleGroupItem } from '@/common/components/ui/toggle-group'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { FigmaNumberField } from '../../FigmaField'
import { GapIcon } from '../FigmaInspectorIcons'
import { INSPECTOR_LABEL_CLASS, INSPECTOR_ROW_LABEL_CLASS } from '../inspector-styles'

interface AutoLayoutAlignGapRowProps {
  currentRow: number
  currentCol: number
  onMatrixSelect: (row: number, col: number) => void
  gap: number
  onGapChange: (gap: number) => void
}

/** 3x3 alignment matrix of the children and the gap between them. */
export function AutoLayoutAlignGapRow({
  currentRow,
  currentCol,
  onMatrixSelect,
  gap,
  onGapChange,
}: AutoLayoutAlignGapRowProps) {
  const { t } = useTranslation()
  return (
    <div className="flex items-center gap-3">
      {/* Căn chỉnh (3x3 Matrix) */}
      <div>
        <Label className={INSPECTOR_LABEL_CLASS}>{t('designer.properties.alignment')}</Label>
        <ToggleGroup
          type="single"
          value={`${currentRow}-${currentCol}`}
          onValueChange={(cell) => {
            // Clicking the active cell again emits '' in a single group; it stays selected.
            if (!cell) return
            const [row, col] = cell.split('-').map(Number)
            onMatrixSelect(row, col)
          }}
          aria-label={t('designer.properties.alignment')}
          className="grid h-[68px] w-[84px] grid-cols-3 grid-rows-3 items-stretch gap-0.5 rounded-lg border border-input/80 bg-field/60 p-1"
        >
          {[0, 1, 2].map((r) =>
            [0, 1, 2].map((c) => {
              const active = currentRow === r && currentCol === c
              const cellLabel = t('designer.autoLayout.alignCell', { row: r + 1, col: c + 1 })
              return (
                <SimpleTooltip key={`${r}-${c}`} content={cellLabel}>
                  <ToggleGroupItem
                    value={`${r}-${c}`}
                    aria-label={cellLabel}
                    className="h-auto min-w-0 rounded border border-transparent p-0 text-muted-foreground/60 transition-all hover:bg-accent/60 hover:text-foreground data-[state=on]:border-primary/40 data-[state=on]:bg-primary/15 data-[state=on]:text-primary data-[state=on]:hover:bg-primary/15 data-[state=on]:hover:text-primary"
                  >
                    {active ? (
                      <svg width="10" height="10" viewBox="0 0 12 12" fill="currentColor">
                        <rect x="1" y="2" width="7" height="1.5" rx="0.5" />
                        <rect x="1" y="5.25" width="10" height="1.5" rx="0.5" />
                        <rect x="1" y="8.5" width="5" height="1.5" rx="0.5" />
                      </svg>
                    ) : (
                      <span className="block h-1 w-1 rounded-full bg-current" />
                    )}
                  </ToggleGroupItem>
                </SimpleTooltip>
              )
            }),
          )}
        </ToggleGroup>
      </div>

      {/* Khoảng cách */}
      <div className="flex flex-col justify-between flex-1 h-[68px]">
        <Label className={INSPECTOR_ROW_LABEL_CLASS}>{t('designer.autoLayout.gap')}</Label>
        <FigmaNumberField
          prefix={<GapIcon />}
          ariaLabel={t('designer.autoLayout.gap')}
          value={gap}
          min={0}
          unit="px"
          onChange={onGapChange}
        />
      </div>
    </div>
  )
}
