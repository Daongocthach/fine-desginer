import { useState } from 'react'
import { Omega } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from './button'
import { Popover, PopoverContent, PopoverTrigger } from './popover'

const symbols = [
  '²',
  '³',
  '⁰',
  '¹',
  '⁴',
  '⁵',
  '₂',
  '₃',
  '₀',
  '₁',
  '°',
  'µ',
  'Ω',
  '%',
  '±',
  '×',
  '÷',
  '≤',
  '≥',
  '≠',
  '∞',
  'Δ',
  'φ',
  'Ø',
]

export function SymbolPicker({
  onInsert,
  onRestoreFocus,
  disabled,
  inline = false,
}: {
  onInsert: (symbol: string) => void
  onRestoreFocus: () => void
  inline?: boolean
  disabled?: boolean
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          disabled={disabled}
          aria-label={t('common.insertSymbol')}
          title={t('common.insertSymbol')}
          onMouseDown={(event) => event.preventDefault()}
          className={
            inline
              ? 'h-7 w-7 shrink-0'
              : 'absolute right-0.5 top-1/2 h-6 w-6 -translate-y-1/2 rounded-lg text-muted-foreground opacity-0 group-hover/symbol:opacity-100 group-focus-within/symbol:opacity-100 data-[state=open]:opacity-100 [@media(hover:none)]:opacity-100'
          }
        >
          <Omega size={16} strokeWidth={1.75} aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-56"
        aria-label={t('common.insertSymbol')}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          onRestoreFocus()
        }}
      >
        <p className="mb-2 font-medium">{t('common.insertSymbol')}</p>
        <div className="grid grid-cols-6 gap-1">
          {symbols.map((symbol) => (
            <Button
              key={symbol}
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => {
                onInsert(symbol)
                setOpen(false)
              }}
            >
              {symbol}
            </Button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}
