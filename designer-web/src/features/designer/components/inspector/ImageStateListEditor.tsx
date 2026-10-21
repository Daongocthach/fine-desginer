import { Plus, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import type { ImageStateItem } from '../../utils/inspector.utils'

/** IMAGE states: the image (and alt text) shown while the bound value equals the state's value. */
export function ImageStateListEditor({
  states,
  onChange,
}: {
  states: ImageStateItem[]
  onChange: (states: ImageStateItem[]) => void
}) {
  const { t } = useTranslation()
  const update = (index: number, patch: Partial<ImageStateItem>) =>
    onChange(states.map((state, position) => (position === index ? { ...state, ...patch } : state)))
  return (
    <div className="space-y-2">
      {states.map((state, index) => {
        const name = state.value || String(index + 1)
        return (
          <div key={index} className="space-y-1 rounded-lg border border-border/60 p-1.5">
            <div className="grid grid-cols-[1fr_auto] items-center gap-1">
              <Input
                aria-label={t('designer.inspector.imageStates.valueOf', { index: index + 1 })}
                placeholder={t('designer.inspector.imageStates.value')}
                value={state.value}
                onChange={(event) => update(index, { value: event.target.value })}
                className="h-7 px-2 font-mono text-xs"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className="h-6 w-6 hover:text-destructive"
                aria-label={t('designer.inspector.imageStates.remove', { name })}
                onClick={() => onChange(states.filter((_, position) => position !== index))}
              >
                <X size={12} />
              </Button>
            </div>
            <Input
              aria-label={t('designer.inspector.imageStates.srcOf', { index: index + 1 })}
              placeholder={t('designer.inspector.imageStates.src')}
              value={state.src}
              onChange={(event) => update(index, { src: event.target.value })}
              className="h-7 px-2 text-xs"
            />
            <Input
              enableSymbols
              aria-label={t('designer.inspector.imageStates.altOf', { index: index + 1 })}
              placeholder={t('designer.inspector.imageStates.alt')}
              value={state.alt}
              onChange={(event) => update(index, { alt: event.target.value })}
              className="h-7 px-2 text-xs"
            />
          </div>
        )
      })}
      <Button
        type="button"
        variant="ghost"
        size="xs"
        className="h-7 gap-1 px-1.5 text-[11px] text-primary hover:text-primary"
        onClick={() => onChange([...states, { value: String(states.length), src: '', alt: '' }])}
      >
        <Plus size={12} /> {t('designer.inspector.imageStates.add')}
      </Button>
    </div>
  )
}
