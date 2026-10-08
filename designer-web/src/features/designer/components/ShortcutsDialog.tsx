import { useTranslation } from 'react-i18next'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/common/components/ui/dialog'
import { formatShortcut, type ShortcutToken } from '../utils/shortcut.utils'

interface ShortcutsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const SHORTCUT_GROUPS: Array<{ titleKey: string; items: Array<{ labelKey: string; keys: ShortcutToken[][] }> }> = [
  {
    titleKey: 'designer.shortcuts.groupEdit',
    items: [
      { labelKey: 'designerHeader.undo', keys: [['mod', 'Z']] },
      {
        labelKey: 'designerHeader.redo',
        keys: [
          ['mod', 'shift', 'Z'],
          ['mod', 'Y'],
        ],
      },
      { labelKey: 'designer.tools.cut', keys: [['mod', 'X']] },
      { labelKey: 'designer.tools.copy', keys: [['mod', 'C']] },
      { labelKey: 'designer.tools.paste', keys: [['mod', 'V']] },
      { labelKey: 'designer.canvas.duplicate', keys: [['mod', 'D']] },
      { labelKey: 'designer.canvas.delete', keys: [['Delete'], ['⌫']] },
      { labelKey: 'designer.shortcuts.save', keys: [['mod', 'S']] },
    ],
  },
  {
    titleKey: 'designer.shortcuts.groupSelect',
    items: [
      { labelKey: 'designer.shortcuts.selectAll', keys: [['mod', 'A']] },
      { labelKey: 'designer.shortcuts.addToSelection', keys: [['shift', 'Click']] },
      { labelKey: 'designer.shortcuts.marqueeOverWidgets', keys: [['mod', 'Drag']] },
      { labelKey: 'designer.shortcuts.clearSelection', keys: [['Esc']] },
      { labelKey: 'designer.shortcuts.nudge', keys: [['←↑→↓']] },
      { labelKey: 'designer.shortcuts.nudgeLarge', keys: [['shift', '←↑→↓']] },
      { labelKey: 'designer.shortcuts.nudgeFine', keys: [['alt', '←↑→↓']] },
      { labelKey: 'designer.shortcuts.measure', keys: [['alt', 'Hover']] },
    ],
  },
  {
    titleKey: 'designer.shortcuts.groupArrange',
    items: [
      { labelKey: 'designer.tools.group', keys: [['mod', 'G']] },
      { labelKey: 'designer.tools.ungroup', keys: [['mod', 'shift', 'G']] },
      { labelKey: 'designer.tools.bringForward', keys: [['mod', ']']] },
      { labelKey: 'designer.tools.sendBackward', keys: [['mod', '[']] },
      { labelKey: 'designer.canvas.bringToFront', keys: [['mod', 'shift', ']']] },
      { labelKey: 'designer.canvas.sendToBack', keys: [['mod', 'shift', '[']] },
      { labelKey: 'designer.canvas.lock', keys: [['mod', 'shift', 'L']] },
      { labelKey: 'designer.canvas.hide', keys: [['mod', 'shift', 'H']] },
      { labelKey: 'designer.tools.alignLeft', keys: [['alt', 'A']] },
      { labelKey: 'designer.tools.alignHCenter', keys: [['alt', 'H']] },
      { labelKey: 'designer.tools.alignRight', keys: [['alt', 'D']] },
      { labelKey: 'designer.tools.alignTop', keys: [['alt', 'W']] },
      { labelKey: 'designer.tools.alignVCenter', keys: [['alt', 'V']] },
      { labelKey: 'designer.tools.alignBottom', keys: [['alt', 'S']] },
    ],
  },
  {
    titleKey: 'designer.shortcuts.groupView',
    items: [
      { labelKey: 'designer.zoomIn', keys: [['mod', '+']] },
      { labelKey: 'designer.zoomOut', keys: [['mod', '−']] },
      { labelKey: 'designer.shortcuts.zoomReset', keys: [['mod', '0']] },
      { labelKey: 'designer.canvas.fitToWindow', keys: [['shift', '1']] },
      { labelKey: 'designer.canvas.pointerTool', keys: [['V']] },
      { labelKey: 'designer.canvas.handTool', keys: [['H'], ['Space']] },
      { labelKey: 'designer.shortcuts.toggleLeft', keys: [['mod', 'B']] },
      { labelKey: 'designer.shortcuts.toggleRight', keys: [['mod', '\\']] },
      { labelKey: 'designer.shortcuts.open', keys: [['?']] },
    ],
  },
  {
    titleKey: 'designer.shortcuts.groupText',
    items: [
      {
        labelKey: 'designer.shortcuts.increaseFontSize',
        keys: [
          ['mod', '+'],
          ['mod', 'shift', '>'],
        ],
      },
      {
        labelKey: 'designer.shortcuts.decreaseFontSize',
        keys: [
          ['mod', '−'],
          ['mod', 'shift', '<'],
        ],
      },
      { labelKey: 'designer.shortcuts.bold', keys: [['mod', 'B']] },
      { labelKey: 'designer.shortcuts.italic', keys: [['mod', 'I']] },
      { labelKey: 'designer.shortcuts.underline', keys: [['mod', 'U']] },
      { labelKey: 'designer.shortcuts.strikethrough', keys: [['mod', 'shift', 'X']] },
      { labelKey: 'designer.shortcuts.alignLeft', keys: [['mod', 'shift', 'L']] },
      { labelKey: 'designer.shortcuts.alignCenter', keys: [['mod', 'shift', 'E']] },
      { labelKey: 'designer.shortcuts.alignRight', keys: [['mod', 'shift', 'R']] },
      { labelKey: 'designer.shortcuts.toggleCase', keys: [['mod', 'shift', 'K']] },
    ],
  },
]

/** Reference of every designer keyboard shortcut, with the modifier names of the current OS. */
export function ShortcutsDialog({ open, onOpenChange }: ShortcutsDialogProps) {
  const { t } = useTranslation()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[min(720px,calc(100dvh-32px))] w-[min(760px,calc(100vw-32px))] max-w-none overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t('designer.shortcuts.title')}</DialogTitle>
          <DialogDescription>{t('designer.shortcuts.description')}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-5 sm:grid-cols-2">
          {SHORTCUT_GROUPS.map((group) => (
            <section key={group.titleKey} aria-label={t(group.titleKey)}>
              <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t(group.titleKey)}
              </h3>
              <dl className="divide-y divide-border rounded-xl border border-border">
                {group.items.map((item) => (
                  <div key={item.labelKey} className="flex items-center justify-between gap-3 px-3 py-1.5 text-xs">
                    <dt className="text-foreground">{t(item.labelKey)}</dt>
                    <dd className="flex shrink-0 gap-1">
                      {item.keys.map((combo) => (
                        <kbd
                          key={combo.join('-')}
                          className="rounded-md border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                        >
                          {formatShortcut(combo)}
                        </kbd>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
