import { Fragment, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Card } from '@/common/components/ui/card'
import type { DesignerShortcut, DesignerShortcutId, ShortcutKey } from '../../types/support-content.types'
import { isApplePlatform } from '../../utils/device-info.utils'

interface KeyboardShortcutsCardProps {
  shortcuts: readonly DesignerShortcut[]
  descriptions: Record<DesignerShortcutId, string>
}

/** Designer shortcuts with the modifier keys of the current platform (⌘ on Apple devices). */
export function KeyboardShortcutsCard({ shortcuts, descriptions }: KeyboardShortcutsCardProps) {
  const { t } = useTranslation()
  const [apple] = useState(isApplePlatform)

  const keyLabel = (key: ShortcutKey) => {
    if (key === 'Mod') return apple ? '⌘' : 'Ctrl'
    if (key === 'Shift') return apple ? '⇧' : 'Shift'
    if (key === 'Backspace') return apple ? '⌫' : 'Backspace'
    if (key === 'arrows') return t('settings.helpCenter.keys.arrows')
    if (key === 'wheel') return t('settings.helpCenter.keys.wheel')
    return key
  }

  return (
    <Card className="overflow-hidden">
      <ul role="list" className="divide-y divide-border">
        {shortcuts.map((shortcut) => (
          <li key={shortcut.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-5 py-2.5">
            <span className="min-w-0 text-sm text-foreground">{descriptions[shortcut.id]}</span>
            <span className="flex flex-wrap items-center justify-end gap-x-2 gap-y-1">
              {shortcut.combos.map((combo, index) => (
                <Fragment key={combo.join('+')}>
                  {index > 0 && (
                    <span className="text-xs text-muted-foreground">{t('settings.helpCenter.keys.or')}</span>
                  )}
                  <kbd className="inline-flex items-center gap-1 font-sans">
                    {combo.map((key) => (
                      <kbd
                        key={key}
                        className="min-w-6 rounded-md border border-border bg-muted px-1.5 py-0.5 text-center font-mono text-[11px] font-medium text-foreground shadow-xs"
                      >
                        {keyLabel(key)}
                      </kbd>
                    ))}
                  </kbd>
                </Fragment>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  )
}
