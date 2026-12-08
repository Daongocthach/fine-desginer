import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Image as ImageIcon } from 'lucide-react'
import { toast } from '@/common/components/ui/sonner'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { INSPECTOR_SCROLL_CLASS_NAME } from '../constants/designer.constants'
import { FigmaColorPill, FigmaNumberField } from './FigmaField'
import { WidgetInspectorStyle } from './inspector/WidgetInspectorStyle'
import { NumberControl, PropRow, TextControl } from './inspector/InspectorControls'
import { INSPECTOR_PAIR_CLASS } from './inspector/inspector-styles'
import { InspectorCardList, InspectorFlatSection, InspectorSection, InspectorToggle } from './InspectorSection'
import { InspectorIconButton } from './inspector/InspectorButtons'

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

/** Screen Design uses the same flat sections and stacked controls as widget inspectors. */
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
        <InspectorCardList flat>
          <WidgetInspectorStyle>
            <InspectorFlatSection hideTitle title={t('designer.inspector.groups.content')}>
              <TextControl
                enableSymbols
                label={t('designer.properties.screenName')}
                value={screenName}
                onChange={(value) => handleField('screenName', value)}
              />
            </InspectorFlatSection>

            <InspectorFlatSection title={t('designer.inspector.groups.textGeometry')}>
              <PropRow label={t('designer.properties.dimensions')}>
                <div className={`w-full ${INSPECTOR_PAIR_CLASS}`}>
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
              </PropRow>
            </InspectorFlatSection>

            <InspectorFlatSection title={t('designer.inspector.groups.fill')}>
              <PropRow label={t('designer.properties.background')}>
                <FigmaColorPill
                  ariaLabel={t('designer.properties.background')}
                  color={backgroundColor}
                  onChangeColor={(value) => handleField('backgroundColor', value)}
                  className="min-w-0 flex-1"
                />
                <SimpleTooltip content={t('designer.properties.backgroundImage')}>
                  <InspectorIconButton
                    field
                    variant="outline"
                    type="button"
                    onClick={() => toast.info(t('designer.properties.chooseImageHint'))}
                    aria-label={t('designer.properties.backgroundImage')}
                  >
                    <ImageIcon size={14} aria-hidden="true" />
                  </InspectorIconButton>
                </SimpleTooltip>
              </PropRow>
            </InspectorFlatSection>

            {runtimeSection}

            <InspectorSection id="screen.grid" title={t('designer.properties.gridAndSnapping')} defaultOpen={false}>
              <InspectorToggle
                label={t('designer.properties.showGrid')}
                value={showGrid}
                onChange={(value) => handleField('showGrid', value)}
              />
              <NumberControl
                label={t('designer.properties.gridSize')}
                prefix="G"
                value={gridSize}
                min={0.1}
                max={100}
                unit="px"
                onChange={(value) => handleField('gridSize', value)}
              />
              <PropRow label={t('designer.properties.gridColor')}>
                <FigmaColorPill
                  ariaLabel={t('designer.properties.gridColor')}
                  color={gridColor}
                  allowGradient={false}
                  onChangeColor={(value) => handleField('gridColor', value)}
                  className="min-w-0 flex-1"
                />
              </PropRow>
              <InspectorToggle
                label={t('designer.properties.snapToGrid')}
                value={snapToGrid}
                onChange={(value) => handleField('snapToGrid', value)}
              />
            </InspectorSection>
          </WidgetInspectorStyle>
        </InspectorCardList>
      </div>
    </div>
  )
}
