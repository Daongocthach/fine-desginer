import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { cn } from '@/utils/cn'
import type { AutoLayoutConfig } from '../../../types/auto-layout.types'
import { INSPECTOR_LABEL_CLASS } from '../inspector-styles'
import { FlexColumnIcon, FlexRowIcon, FlexWrapIcon, GridLayoutIcon, ReverseDirectionIcon } from '../FigmaInspectorIcons'
import { DIRECTION_BUTTON_ACTIVE_CLASS, DIRECTION_BUTTON_INACTIVE_CLASS } from './figma-design.constants'

interface AutoLayoutDirectionRowProps {
  mode: AutoLayoutConfig['mode']
  direction: NonNullable<AutoLayoutConfig['direction']>
  wrap: boolean
  setLayout: (patch: Partial<AutoLayoutConfig>) => void
}

/** Flow of the children: row, column, wrap or grid, plus the wrap toggle. */
export function AutoLayoutDirectionRow({ mode, direction, wrap, setLayout }: AutoLayoutDirectionRowProps) {
  const { t } = useTranslation()
  const options: Array<{
    key: string
    title: string
    active: boolean
    patch: Partial<AutoLayoutConfig>
    icon: ReactNode
  }> = [
    {
      key: 'row',
      title: t('designer.autoLayout.directionRow'),
      active: mode === 'flex' && direction === 'row' && !wrap,
      patch: { mode: 'flex', direction: 'row', wrap: false },
      icon: <FlexRowIcon />,
    },
    {
      key: 'column',
      title: t('designer.autoLayout.directionColumn'),
      active: mode === 'flex' && direction === 'column',
      patch: { mode: 'flex', direction: 'column', wrap: false },
      icon: <FlexColumnIcon />,
    },
    {
      key: 'wrap',
      title: t('designer.autoLayout.wrap'),
      active: mode === 'flex' && wrap,
      patch: { mode: 'flex', wrap: true },
      icon: <FlexWrapIcon />,
    },
    {
      key: 'grid',
      title: t('designer.autoLayout.modeGrid'),
      active: mode === 'grid',
      patch: { mode: 'grid' },
      icon: <GridLayoutIcon />,
    },
  ]
  return (
    <div>
      <label className={INSPECTOR_LABEL_CLASS}>{t('designer.inspector.fields.direction')}</label>
      <div className="flex items-center gap-1.5">
        <div className="flex flex-1 h-8 items-center rounded-lg border border-input/70 bg-field/40 p-0.5">
          {options.map((option) => (
            <Button
              key={option.key}
              type="button"
              variant="ghost"
              size={null}
              onClick={() => setLayout(option.patch)}
              title={option.title}
              className={cn(
                'h-7 flex-1 transition-all active:scale-100',
                option.active ? DIRECTION_BUTTON_ACTIVE_CLASS : DIRECTION_BUTTON_INACTIVE_CLASS,
              )}
            >
              {option.icon}
            </Button>
          ))}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={() => setLayout({ wrap: !wrap })}
          title={t('designer.inspector.fields.wrapChildren')}
          aria-label={t('designer.inspector.fields.wrapChildren')}
          aria-pressed={wrap}
          className="shrink-0 border border-input/70 bg-field/50 text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors active:scale-100"
        >
          <ReverseDirectionIcon />
        </Button>
      </div>
    </div>
  )
}
