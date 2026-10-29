import { ChevronDown, ChevronUp } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import type { LayoutSizeMode } from '../../../types/auto-layout.types'
import { round1Dec } from './figma-design.utils'

interface AutoLayoutSizeFieldProps {
  /** Prefix shown in the field (`W` / `H`). */
  prefix: string
  value: number
  onValueChange: (value: number) => void
  sizeMode: LayoutSizeMode
  onSizeModeChange: (mode: LayoutSizeMode) => void
}

/** One size of the container: number input with steppers and its fill / fixed mode. */
export function AutoLayoutSizeField({
  prefix,
  value,
  onValueChange,
  sizeMode,
  onSizeModeChange,
}: AutoLayoutSizeFieldProps) {
  const { t } = useTranslation()
  return (
    <div className="flex h-8.5 items-center rounded-lg border border-input/80 bg-field/70 pl-2 pr-0 transition-colors hover:border-input focus-within:border-primary focus-within:bg-field overflow-hidden">
      <span className="mr-1 text-2xs font-semibold text-muted-foreground shrink-0 select-none">{prefix}</span>
      <input
        type="number"
        step="0.1"
        value={value}
        min={1}
        onChange={(e) => onValueChange(Math.max(1, round1Dec(parseFloat(e.target.value) || 1)))}
        className="w-11 bg-transparent font-mono text-xs text-foreground focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      <div className="flex h-full w-4 shrink-0 flex-col border-l border-input/60">
        <Button
          type="button"
          variant="ghost"
          size={null}
          tabIndex={-1}
          onClick={() => onValueChange(round1Dec(value + 1))}
          className="h-auto flex-1 rounded-none p-0 active:scale-100 text-muted-foreground/70 hover:bg-foreground/[0.06] hover:text-foreground active:bg-foreground/10"
          aria-label={t('common.increaseValue')}
        >
          <ChevronUp size={9} strokeWidth={2.5} />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size={null}
          tabIndex={-1}
          disabled={value <= 1}
          onClick={() => onValueChange(Math.max(1, round1Dec(value - 1)))}
          className="h-auto flex-1 rounded-none p-0 active:scale-100 border-t border-input/60 text-muted-foreground/70 hover:bg-foreground/[0.06] hover:text-foreground active:bg-foreground/10 disabled:opacity-25"
          aria-label={t('common.decreaseValue')}
        >
          <ChevronDown size={9} strokeWidth={2.5} />
        </Button>
      </div>
      <Select value={sizeMode} onValueChange={(val) => onSizeModeChange(val as LayoutSizeMode)}>
        <SelectTrigger className="ml-0.5 h-6 border-0 bg-transparent px-1 text-2xs font-medium text-muted-foreground hover:text-foreground focus:ring-0 shadow-none">
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="text-xs">
          <SelectItem value="fill">{t('designer.inspector.fields.stretch')}</SelectItem>
          <SelectItem value="fixed">{t('designer.inspector.fields.fixedSize')}</SelectItem>
        </SelectContent>
      </Select>
    </div>
  )
}
