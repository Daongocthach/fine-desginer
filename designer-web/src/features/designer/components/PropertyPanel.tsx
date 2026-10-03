import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Folder, Monitor, Tablet, Smartphone } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { ColorInput } from '@/common/components/ui/color-input'
import { FormField } from '@/common/components/ui/form-field'
import { Input } from '@/common/components/ui/input'
import { NumberInput } from '@/common/components/ui/number-input'
import { Textarea } from '@/common/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/common/components/ui/select'
import { toast } from '@/common/components/ui/sonner'
import { RESOLUTION_OPTIONS } from '@/features/screens/constants'
import { INSPECTOR_SCROLL_CLASS_NAME } from '../constants/designer.constants'
import { InspectorHeader, InspectorSection, InspectorToggle } from './InspectorSection'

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
}

const RESOLUTION_GROUPS = [
  { category: 'desktop', icon: Monitor },
  { category: 'tablet', icon: Tablet },
  { category: 'mobile', icon: Smartphone },
] as const

/**
 * "Design" tab while nothing is selected: the screen itself, grouped as
 * Information → Size → Background → Grid & snapping.
 */
export function PropertyPanel({
  screenName = '',
  description = '',
  backgroundColor = '#ffffff',
  screenWidth = 1920,
  screenHeight = 1080,
  showGrid = true,
  gridSize = 10,
  gridColor = '#94a3b8',
  snapToGrid = true,
  onScreenChange,
}: PropertyPanelProps) {
  const { t } = useTranslation()
  const [fillMode, setFillMode] = useState('Fit')

  const handleField = (key: string, val: string | number | boolean) => {
    onScreenChange?.(key, val)
  }

  return (
    <div className="flex h-full min-h-0 w-full select-none flex-col bg-background text-xs text-foreground">
      <InspectorHeader
        title={screenName || t('designer.properties.screen')}
        subtitle={`${t('designer.properties.screen')} · ${screenWidth} × ${screenHeight}`}
      />
      <div className={INSPECTOR_SCROLL_CLASS_NAME}>
        <InspectorSection id="screen.info" title={t('designer.inspector.screen.info')}>
          <Input
            label={t('designer.properties.screenName')}
            value={screenName}
            onChange={(e) => handleField('screenName', e.target.value)}
            className="h-8 text-xs font-medium"
          />
          <Textarea
            label={t('designer.properties.description')}
            value={description}
            onChange={(e) => handleField('description', e.target.value)}
            rows={2}
            className="resize-none text-xs leading-relaxed"
          />
        </InspectorSection>

        <InspectorSection id="screen.size" title={t('designer.inspector.screen.size')}>
          <Select
            value={
              RESOLUTION_OPTIONS.find((opt) => opt.width === screenWidth && opt.height === screenHeight)?.label ??
              'custom'
            }
            onValueChange={(val) => {
              if (val === 'custom') return
              const matched = RESOLUTION_OPTIONS.find((opt) => opt.label === val)
              if (matched) handleField('resolution', matched.label)
            }}
          >
            <SelectTrigger label={t('designer.properties.resolutionPreset')} className="h-8 text-xs">
              <SelectValue placeholder={t('designer.properties.customResolution')} />
            </SelectTrigger>
            <SelectContent className="text-xs">
              {RESOLUTION_GROUPS.map(({ category, icon: Icon }) => (
                <SelectGroup key={category}>
                  <SelectLabel className="flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    <Icon size={12} /> {t(`designer.screenProperties.resolutionGroups.${category}`)}
                  </SelectLabel>
                  {RESOLUTION_OPTIONS.filter((opt) => opt.category === category).map((opt) => (
                    <SelectItem key={opt.label} value={opt.label}>
                      {opt.label}
                    </SelectItem>
                  ))}
                  <SelectSeparator />
                </SelectGroup>
              ))}
              <SelectItem value="custom" disabled>
                {t('designer.properties.customResolution')}
              </SelectItem>
            </SelectContent>
          </Select>
          <div className="grid grid-cols-2 gap-2">
            <NumberInput
              label={`${t('designer.properties.width')} (W)`}
              value={screenWidth}
              min={320}
              max={7680}
              step={10}
              unit="px"
              onValueChange={(val) => handleField('width', val)}
            />
            <NumberInput
              label={`${t('designer.properties.height')} (H)`}
              value={screenHeight}
              min={240}
              max={4320}
              step={10}
              unit="px"
              onValueChange={(val) => handleField('height', val)}
            />
          </div>
        </InspectorSection>

        <InspectorSection id="screen.background" title={t('designer.inspector.screen.background')}>
          <ColorInput
            label={t('designer.properties.background')}
            value={backgroundColor}
            onValueChange={(value) => handleField('backgroundColor', value)}
            placeholder="#ffffff"
          />
          <FormField label={t('designer.properties.backgroundImage')}>
            <Button
              type="button"
              variant="outline"
              onClick={() => toast.info(t('designer.properties.chooseImageHint'))}
              className="h-8 w-full justify-start gap-2 border-input bg-field px-3 text-xs font-normal text-muted-foreground hover:bg-field-hover hover:text-foreground"
            >
              <Folder size={14} aria-hidden="true" />
              <span>{t('designer.properties.chooseImage')}</span>
            </Button>
          </FormField>
          <Select
            value={fillMode}
            onValueChange={(val) => {
              setFillMode(val)
              handleField('fillMode', val)
            }}
          >
            <SelectTrigger label={t('designer.properties.fillMode')} className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="text-xs">
              <SelectItem value="Fit">{t('designer.properties.fillFit')}</SelectItem>
              <SelectItem value="Cover">{t('designer.properties.fillCover')}</SelectItem>
              <SelectItem value="Stretch">{t('designer.properties.fillStretch')}</SelectItem>
              <SelectItem value="Center">{t('designer.properties.fillCenter')}</SelectItem>
            </SelectContent>
          </Select>
        </InspectorSection>

        <InspectorSection id="screen.grid" title={t('designer.inspector.screen.grid')}>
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
        </InspectorSection>
      </div>
    </div>
  )
}
