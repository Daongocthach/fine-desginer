import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { finiteOrUndefined } from '../utils/control-widgets.utils'
import type { WidgetComponentProps } from '../types'
import { isWithinWriteLimits } from '../utils/binding-write.utils'
import { usesKeypad } from '../utils/keypad.utils'
import { useControlDraft } from './useControlDraft'

/** Draft, validation error and keypad state of a writable numeric input. */
export function useNumericInput(config: Record<string, unknown>, onValueChange: WidgetComponentProps['onValueChange']) {
  const { t } = useTranslation()
  const { draft, draftRef, setDraft } = useControlDraft<string>()
  const [error, setError] = useState<string | null>(null)
  // Touch panels: an on-screen number pad instead of the system keyboard (`keypad`: auto/always/never).
  const [keypad] = useState(() => usesKeypad(config.keypad))
  const [keypadOpen, setKeypadOpen] = useState(false)

  const discard = () => {
    setDraft(null)
    setError(null)
  }
  // Writes `raw` when it is a number within min/max (never clamped, E7); false when refused.
  const submitText = (raw: string): boolean => {
    const parsed = raw.trim() === '' ? Number.NaN : Number(raw.trim().replace(',', '.'))
    if (!Number.isFinite(parsed)) {
      setError(t('widgets.write.invalidNumber'))
      return false
    }
    if (!isWithinWriteLimits(config, parsed)) {
      setError(
        t('widgets.write.outOfRange', {
          min: finiteOrUndefined(config.min) ?? '−∞',
          max: finiteOrUndefined(config.max) ?? '∞',
        }),
      )
      return false
    }
    discard()
    void onValueChange?.(parsed)
    return true
  }
  // Enter writes the draft.
  const submit = () => {
    const raw = draftRef.current
    if (raw === null) return
    submitText(raw)
  }
  const openKeypad = () => {
    setError(null)
    setKeypadOpen(true)
  }
  const changeDraft = (next: string) => {
    setDraft(next)
    setError(null)
  }
  const submitKeypad = (raw: string) => {
    if (submitText(raw)) setKeypadOpen(false)
  }
  const cancelKeypad = () => {
    setKeypadOpen(false)
    setError(null)
  }

  return { draft, error, keypad, keypadOpen, discard, submit, openKeypad, changeDraft, submitKeypad, cancelKeypad }
}
