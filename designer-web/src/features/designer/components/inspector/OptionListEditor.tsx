import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import type { OptionItem } from '../../utils/inspector.utils'

/** Compact list of label / value pairs with add, reorder and remove. */
export function OptionListEditor({
  options,
  onChange,
}: {
  options: OptionItem[]
  onChange: (options: OptionItem[]) => void
}) {
  const { t } = useTranslation()
  const update = (index: number, patch: Partial<OptionItem>) =>
    onChange(options.map((option, position) => (position === index ? { ...option, ...patch } : option)))
  const move = (index: number, delta: number) => {
    const target = index + delta
    if (target < 0 || target >= options.length) return
    const next = [...options]
    ;[next[index], next[target]] = [next[target], next[index]]
    onChange(next)
  }
  return (
    <div className="space-y-1">
      {options.length > 0 && (
        <div className="grid grid-cols-[1fr_1fr_auto] gap-1 px-0.5 text-[10px] text-muted-foreground">
          <span>{t('designer.inspector.options.label')}</span>
          <span>{t('designer.inspector.options.value')}</span>
          <span className="w-[72px]" />
        </div>
      )}
      {options.map((option, index) => {
        const name = option.label || String(index + 1)
        return (
          <div key={index} className="group grid grid-cols-[1fr_1fr_auto] items-center gap-1">
            <Input
              enableSymbols
              aria-label={t('designer.inspector.options.labelOf', { index: index + 1 })}
              value={option.label}
              onChange={(event) => update(index, { label: event.target.value })}
              className="h-7 rounded-md px-2 text-xs"
            />
            <Input
              aria-label={t('designer.inspector.options.valueOf', { index: index + 1 })}
              value={option.value}
              onChange={(event) => update(index, { value: event.target.value })}
              className="h-7 rounded-md px-2 font-mono text-xs"
            />
            <div className="flex w-[72px] items-center justify-end opacity-60 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className="h-6 w-6"
                disabled={index === 0}
                aria-label={t('designer.inspector.options.moveUp', { name })}
                onClick={() => move(index, -1)}
              >
                <ArrowUp size={12} />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className="h-6 w-6"
                disabled={index === options.length - 1}
                aria-label={t('designer.inspector.options.moveDown', { name })}
                onClick={() => move(index, 1)}
              >
                <ArrowDown size={12} />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className="h-6 w-6 hover:text-destructive"
                aria-label={t('designer.inspector.options.remove', { name })}
                onClick={() => onChange(options.filter((_, position) => position !== index))}
              >
                <X size={12} />
              </Button>
            </div>
          </div>
        )
      })}
      <Button
        type="button"
        variant="ghost"
        size="xs"
        className="h-7 gap-1 px-1.5 text-[11px] text-primary hover:text-primary"
        onClick={() => {
          const index = options.length + 1
          onChange([
            ...options,
            { label: t('designer.inspector.options.newOption', { index }), value: `option${index}` },
          ])
        }}
      >
        <Plus size={12} /> {t('designer.inspector.options.add')}
      </Button>
    </div>
  )
}
