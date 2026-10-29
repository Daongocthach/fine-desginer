import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { cn } from '@/utils/cn'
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
        <label className={INSPECTOR_LABEL_CLASS}>{t('designer.properties.alignment')}</label>
        <div className="grid grid-cols-3 grid-rows-3 h-[68px] w-[84px] gap-0.5 rounded-lg border border-input/80 bg-field/60 p-1">
          {[0, 1, 2].map((r) =>
            [0, 1, 2].map((c) => {
              const active = currentRow === r && currentCol === c
              return (
                <Button
                  key={`${r}-${c}`}
                  type="button"
                  variant="ghost"
                  size={null}
                  onClick={() => onMatrixSelect(r, c)}
                  title={`Căn hàng ${r + 1}, cột ${c + 1}`}
                  className={cn(
                    'h-auto rounded p-0 transition-all active:scale-100',
                    active
                      ? 'bg-primary/15 text-primary border border-primary/40 hover:bg-primary/15 hover:text-primary'
                      : 'text-muted-foreground/60 hover:bg-muted/60 hover:text-foreground',
                  )}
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
                </Button>
              )
            }),
          )}
        </div>
      </div>

      {/* Khoảng cách */}
      <div className="flex flex-col justify-between flex-1 h-[68px]">
        <label className={INSPECTOR_ROW_LABEL_CLASS}>{t('designer.autoLayout.gap')}</label>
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
