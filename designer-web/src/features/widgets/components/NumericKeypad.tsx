import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Delete } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/common/components/ui/dialog'
import { cn } from '@/utils/cn'

interface NumericKeypadProps {
  open: boolean
  title: string
  initial: string
  unit?: string
  min?: number
  max?: number
  /** Error of the last submit (out of range, not a number). */
  error?: string | null
  onSubmit: (text: string) => void
  onCancel: () => void
}

const KEYS = ['7', '8', '9', '4', '5', '6', '1', '2', '3', '±', '0', '.']

/**
 * On-screen number pad for touch panels: no system keyboard needed. Shows
 * the allowed range; the value is written only with "Enter".
 */
export function NumericKeypad({ open, title, initial, unit, min, max, error, onSubmit, onCancel }: NumericKeypadProps) {
  const { t } = useTranslation()
  const [text, setText] = useState(initial)
  const [fresh, setFresh] = useState(true)
  const press = (key: string) => {
    setText((current) => {
      const base = fresh ? '' : current
      if (key === '±') return base.startsWith('-') ? base.slice(1) : `-${base}`
      if (key === '.') return base.includes('.') ? base : `${base || '0'}.`
      if (base.length >= 16) return base
      return base === '0' ? key : `${base}${key}`
    })
    setFresh(false)
  }
  const range =
    min !== undefined || max !== undefined
      ? t('widgets.keypad.range', { min: min ?? '−∞', max: max ?? '∞' })
      : undefined
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onCancel()}>
      <DialogContent className="w-[19rem] max-w-[calc(100vw-1rem)] gap-3 p-4">
        <DialogTitle className="text-sm">{title}</DialogTitle>
        <DialogDescription className={cn('text-xs', !range && 'sr-only')}>
          {range ?? t('widgets.keypad.description')}
        </DialogDescription>
        <output
          aria-live="polite"
          className={cn(
            'flex h-12 items-center justify-end gap-1 rounded-lg border bg-muted/40 px-3 font-mono text-2xl tabular-nums',
            error ? 'border-destructive' : 'border-border',
          )}
        >
          <span className={cn(fresh && 'text-muted-foreground')}>{text || '0'}</span>
          {unit && <span className="text-sm text-muted-foreground">{unit}</span>}
        </output>
        {error && (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )}
        <div className="grid grid-cols-3 gap-2">
          {KEYS.map((key) => (
            <Button
              key={key}
              type="button"
              variant="outline"
              className="h-12 text-lg font-semibold"
              onClick={() => press(key)}
            >
              {key}
            </Button>
          ))}
          <Button
            type="button"
            variant="outline"
            className="h-12"
            aria-label={t('widgets.keypad.clear')}
            onClick={() => {
              setText('')
              setFresh(false)
            }}
          >
            C
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-12"
            aria-label={t('widgets.keypad.backspace')}
            onClick={() => {
              setText((current) => (fresh ? '' : current.slice(0, -1)))
              setFresh(false)
            }}
          >
            <Delete size={18} />
          </Button>
          <Button type="button" variant="ghost" className="h-12" onClick={onCancel}>
            {t('widgets.keypad.cancel')}
          </Button>
        </div>
        <Button type="button" className="h-12 text-base" onClick={() => onSubmit(text)}>
          {t('widgets.keypad.enter')}
        </Button>
      </DialogContent>
    </Dialog>
  )
}
