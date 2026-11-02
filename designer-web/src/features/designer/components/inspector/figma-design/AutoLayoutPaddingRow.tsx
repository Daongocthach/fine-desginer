import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Label } from '@/common/components/ui/label'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { FigmaNumberField } from '../../FigmaField'
import type { AutoLayoutConfig, AutoLayoutPadding } from '../../../types/auto-layout.types'
import { IndividualSidesIcon, PaddingHorizontalIcon, PaddingVerticalIcon } from '../FigmaInspectorIcons'
import { INSPECTOR_LABEL_CLASS } from '../inspector-styles'

interface AutoLayoutPaddingRowProps {
  padding: AutoLayoutPadding
  setLayout: (patch: Partial<AutoLayoutConfig>) => void
  individualPadding: boolean
  setIndividualPadding: (value: boolean) => void
}

/** Padding of the container: horizontal / vertical pairs, or each side on its own. */
export function AutoLayoutPaddingRow({
  padding,
  setLayout,
  individualPadding,
  setIndividualPadding,
}: AutoLayoutPaddingRowProps) {
  const { t } = useTranslation()
  return (
    <div>
      <Label className={INSPECTOR_LABEL_CLASS}>{t('designer.inspector.fields.padding')}</Label>
      {!individualPadding ? (
        <div className="flex items-center gap-1.5">
          <div className="grid flex-1 grid-cols-2 gap-2">
            <FigmaNumberField
              prefix={<PaddingHorizontalIcon />}
              ariaLabel={t('designer.inspector.fields.paddingHorizontal')}
              value={padding.left}
              min={0}
              unit="px"
              onChange={(val) =>
                setLayout({
                  padding: { ...padding, left: Math.max(0, val), right: Math.max(0, val) },
                })
              }
            />
            <FigmaNumberField
              prefix={<PaddingVerticalIcon />}
              ariaLabel={t('designer.inspector.fields.paddingVertical')}
              value={padding.top}
              min={0}
              unit="px"
              onChange={(val) =>
                setLayout({
                  padding: { ...padding, top: Math.max(0, val), bottom: Math.max(0, val) },
                })
              }
            />
          </div>
          <SimpleTooltip content={t('designer.inspector.fields.individualPadding')}>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => setIndividualPadding(true)}
              aria-label={t('designer.inspector.fields.individualPadding')}
              className="h-8.5 w-8.5 shrink-0 border border-input/70 bg-field/50 text-muted-foreground hover:text-foreground hover:bg-accent/60 transition-colors active:scale-100"
            >
              <IndividualSidesIcon />
            </Button>
          </SimpleTooltip>
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className="grid grid-cols-4 gap-1.5">
            <FigmaNumberField
              prefix="T"
              value={padding.top}
              min={0}
              onChange={(val) => setLayout({ padding: { ...padding, top: Math.max(0, val) } })}
            />
            <FigmaNumberField
              prefix="R"
              value={padding.right}
              min={0}
              onChange={(val) => setLayout({ padding: { ...padding, right: Math.max(0, val) } })}
            />
            <FigmaNumberField
              prefix="B"
              value={padding.bottom}
              min={0}
              onChange={(val) => setLayout({ padding: { ...padding, bottom: Math.max(0, val) } })}
            />
            <FigmaNumberField
              prefix="L"
              value={padding.left}
              min={0}
              onChange={(val) => setLayout({ padding: { ...padding, left: Math.max(0, val) } })}
            />
          </div>
          <Button
            type="button"
            variant="link"
            size={null}
            onClick={() => setIndividualPadding(false)}
            className="h-auto p-0 text-3xs font-normal"
          >
            {t('designer.inspector.fields.collapsePadding')}
          </Button>
        </div>
      )}
    </div>
  )
}
