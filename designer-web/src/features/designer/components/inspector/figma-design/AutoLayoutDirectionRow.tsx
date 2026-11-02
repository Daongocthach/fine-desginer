import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Label } from '@/common/components/ui/label'
import { Toggle } from '@/common/components/ui/toggle'
import { ToggleGroup, ToggleGroupItem } from '@/common/components/ui/toggle-group'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type { AutoLayoutConfig } from '../../../types/auto-layout.types'
import { INSPECTOR_LABEL_CLASS } from '../inspector-styles'
import { FlexColumnIcon, FlexRowIcon, FlexWrapIcon, GridLayoutIcon, ReverseDirectionIcon } from '../FigmaInspectorIcons'

/** Look of a direction item; matches the former active / inactive button classes. */
const DIRECTION_ITEM_CLASS =
  'h-7 min-w-0 flex-1 border border-transparent text-muted-foreground transition-all hover:bg-accent/60 hover:text-foreground data-[state=on]:border-primary/25 data-[state=on]:bg-primary/10 data-[state=on]:font-semibold data-[state=on]:text-primary data-[state=on]:hover:bg-primary/10 data-[state=on]:hover:text-primary'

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
      <Label className={INSPECTOR_LABEL_CLASS}>{t('designer.inspector.fields.direction')}</Label>
      <div className="flex items-center gap-1.5">
        <ToggleGroup
          type="single"
          value={options.find((option) => option.active)?.key ?? ''}
          onValueChange={(key) => {
            const option = options.find((item) => item.key === key)
            if (option) setLayout(option.patch)
          }}
          aria-label={t('designer.inspector.fields.direction')}
          className="h-8 flex-1 gap-0 rounded-lg border border-input/70 bg-field/40 p-0.5"
        >
          {options.map((option) => (
            <SimpleTooltip key={option.key} content={option.title}>
              <ToggleGroupItem value={option.key} aria-label={option.title} className={DIRECTION_ITEM_CLASS}>
                {option.icon}
              </ToggleGroupItem>
            </SimpleTooltip>
          ))}
        </ToggleGroup>
        <SimpleTooltip content={t('designer.inspector.fields.wrapChildren')}>
          <Toggle
            size="sm"
            pressed={wrap}
            onPressedChange={(next) => setLayout({ wrap: next })}
            aria-label={t('designer.inspector.fields.wrapChildren')}
            className="w-8 shrink-0 border border-input/70 bg-field/50 p-0 text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground"
          >
            <ReverseDirectionIcon />
          </Toggle>
        </SimpleTooltip>
      </div>
    </div>
  )
}
