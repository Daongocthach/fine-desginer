import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Image as ImageIcon } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { toast } from '@/common/components/ui/sonner'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { INSPECTOR_SCROLL_CLASS_NAME } from '../constants/designer.constants'
import { FigmaColorPill, FigmaNumberField } from './FigmaField'
import { InspectorCardList, InspectorSection, InspectorToggle } from './InspectorSection'

interface PropertyPanelProps {
  screenName?: string
  description?: string
  backgroundColor?: string
  screenWidth?: number
  screenHeight?: number
  showGrid?: boolean
  gridSize?: number
  gridColor?: string
  snapToGrid?: boolean
  onScreenChange?: (key: string, value: string | number | boolean) => void
  onOpenProjectSettings?: () => void
  /** Master screen and runtime scaling settings, shown before the grid. */
  runtimeSection?: ReactNode
}

/**
 * "Design" tab while nothing is selected: the screen itself, grouped with
 * dividers: Screen Name & Dimensions, Fill (Background color + opacity), and Grid & snapping.
 */
export function PropertyPanel({
  screenName = '',
  backgroundColor = '#ffffff',
  screenWidth = 1920,
  screenHeight = 1080,
  showGrid = true,
  gridSize = 10,
  gridColor = '#94a3b8',
  snapToGrid = true,
  onScreenChange,
  runtimeSection,
}: PropertyPanelProps) {
  const { t } = useTranslation()

  const handleField = (key: string, val: string | number | boolean) => {
    onScreenChange?.(key, val)
  }

  return (
    <div className="flex h-full min-h-0 w-full select-none flex-col bg-muted text-xs text-foreground dark:bg-background">
      <div className={INSPECTOR_SCROLL_CLASS_NAME}>
        <InspectorCardList>
          <InspectorSection id="screen.general" title={t('designer.properties.screen')}>
            <div className="space-y-3">
              <div className="space-y-1">
                <span className="text-2xs font-medium text-muted-foreground select-none">
                  {t('designer.properties.screenName')}
                </span>
                <Input
                  enableSymbols
                  value={screenName}
                  aria-label={t('designer.properties.screenName')}
                  onChange={(e) => handleField('screenName', e.target.value)}
                  className="h-8.5 border-input/80 bg-field/70 px-2.5 text-xs font-normal"
                />
              </div>

              {/* Kích thước: xuống dòng riêng */}
              <div className="space-y-1">
                <span className="text-2xs font-medium text-muted-foreground select-none">
                  {t('designer.properties.dimensions')}
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <FigmaNumberField
                    prefix="W"
                    ariaLabel={t('designer.properties.width')}
                    value={screenWidth ?? 1920}
                    min={100}
                    unit="px"
                    onChange={(width) => handleField('width', width)}
                  />
                  <FigmaNumberField
                    prefix="H"
                    ariaLabel={t('designer.properties.height')}
                    value={screenHeight ?? 1080}
                    min={100}
                    unit="px"
                    onChange={(height) => handleField('height', height)}
                  />
                </div>
              </div>
            </div>
          </InspectorSection>

          {/* Màu tô / Nền: màu và opacity cùng 1 row */}
          <InspectorSection id="screen.background" title={t('designer.properties.fill')}>
            <div className="space-y-1">
              <span className="text-2xs font-medium text-muted-foreground select-none">
                {t('designer.properties.background')}
              </span>
              <div className="flex items-center gap-1.5">
                <FigmaColorPill
                  ariaLabel={t('designer.properties.background')}
                  color={backgroundColor}
                  onChangeColor={(value) => handleField('backgroundColor', value)}
                  className="flex-1 min-w-0"
                />
                <SimpleTooltip content={t('designer.properties.backgroundImage')}>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => toast.info(t('designer.properties.chooseImageHint'))}
                    className="h-8.5 w-8.5 shrink-0 border border-input/80 bg-field/70 text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                    aria-label={t('designer.properties.backgroundImage')}
                  >
                    <ImageIcon size={14} aria-hidden="true" />
                  </Button>
                </SimpleTooltip>
              </div>
            </div>
          </InspectorSection>

          {runtimeSection}

          <InspectorSection id="screen.grid" title={t('designer.properties.gridAndSnapping')}>
            <div className="space-y-2.5">
              <InspectorToggle
                label={t('designer.properties.showGrid')}
                value={showGrid}
                onChange={(value) => handleField('showGrid', value)}
              />
              <div className="space-y-2">
                <div className="space-y-1">
                  <span className="text-2xs font-medium text-muted-foreground select-none">
                    {t('designer.properties.gridSize')}
                  </span>
                  <FigmaNumberField
                    prefix="G"
                    ariaLabel={t('designer.properties.gridSize')}
                    value={gridSize}
                    min={0.1}
                    max={100}
                    unit="px"
                    onChange={(val) => handleField('gridSize', val)}
                  />
                </div>
                <div className="space-y-1">
                  <span className="text-2xs font-medium text-muted-foreground select-none">
                    {t('designer.properties.gridColor')}
                  </span>
                  <FigmaColorPill color={gridColor} onChangeColor={(value) => handleField('gridColor', value)} />
                </div>
              </div>
              <InspectorToggle
                label={t('designer.properties.snapToGrid')}
                value={snapToGrid}
                onChange={(value) => handleField('snapToGrid', value)}
              />
            </div>
          </InspectorSection>
        </InspectorCardList>
      </div>
    </div>
  )
}
