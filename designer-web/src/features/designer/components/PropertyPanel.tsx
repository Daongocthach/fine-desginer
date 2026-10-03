import { useTranslation } from 'react-i18next'
import { Image as ImageIcon } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { ColorInput } from '@/common/components/ui/color-input'
import { Input } from '@/common/components/ui/input'
import { NumberInput } from '@/common/components/ui/number-input'
import { toast } from '@/common/components/ui/sonner'
import { INSPECTOR_SCROLL_CLASS_NAME } from '../constants/designer.constants'
import { InspectorHeader, InspectorToggle } from './InspectorSection'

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
}

/**
 * "Design" tab while nothing is selected: the screen itself, grouped with
 * dividers: Screen Name, Background / Grid color, and Grid & snapping.
 */
export function PropertyPanel({
  screenName = '',
  backgroundColor = '#ffffff',
  showGrid = true,
  gridSize = 10,
  gridColor = '#94a3b8',
  snapToGrid = true,
  onScreenChange,
}: PropertyPanelProps) {
  const { t } = useTranslation()

  const handleField = (key: string, val: string | number | boolean) => {
    onScreenChange?.(key, val)
  }

  return (
    <div className="flex h-full min-h-0 w-full select-none flex-col bg-background text-xs text-foreground">
      <InspectorHeader title={screenName || t('designer.properties.screen')} />
      <div className={INSPECTOR_SCROLL_CLASS_NAME}>
        <div className="divide-y divide-border">
          {/* Tên màn hình */}
          <div className="p-4 space-y-3">
            <Input
              label={t('designer.properties.screenName')}
              value={screenName}
              onChange={(e) => handleField('screenName', e.target.value)}
              className="h-8 text-xs font-medium"
            />
          </div>

          {/* Màu sắc nền */}
          <div className="p-4 space-y-3">
            <div className="flex items-end gap-1.5">
              <ColorInput
                label={t('designer.properties.background')}
                value={backgroundColor}
                onValueChange={(value) => handleField('backgroundColor', value)}
                placeholder="#ffffff"
                containerClassName="min-w-0 flex-1"
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => toast.info(t('designer.properties.chooseImageHint'))}
                className="h-8 w-8 shrink-0 rounded-xl border-input bg-field text-muted-foreground hover:bg-field-hover hover:text-foreground"
                title={t('designer.properties.backgroundImage')}
                aria-label={t('designer.properties.backgroundImage')}
              >
                <ImageIcon size={14} aria-hidden="true" />
              </Button>
            </div>
          </div>

          {/* Cài đặt lưới */}
          <div className="p-4 space-y-3">
            <InspectorToggle
              label={t('designer.properties.showGrid')}
              value={showGrid}
              onChange={(value) => handleField('showGrid', value)}
            />
            <div className="grid grid-cols-2 gap-2">
              <NumberInput
                label={t('designer.properties.gridSize')}
                value={gridSize}
                min={1}
                max={100}
                step={1}
                unit="px"
                onValueChange={(val) => handleField('gridSize', val)}
              />
              <ColorInput
                label={t('designer.properties.gridColor')}
                value={gridColor}
                fallbackColor="#94a3b8"
                onValueChange={(value) => handleField('gridColor', value)}
                className="px-2"
              />
            </div>
            <InspectorToggle
              label={t('designer.properties.snapToGrid')}
              value={snapToGrid}
              onChange={(value) => handleField('snapToGrid', value)}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
