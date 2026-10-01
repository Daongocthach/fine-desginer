import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Folder, Check, PanelRightClose, Monitor, Tablet, Smartphone } from 'lucide-react'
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
  onClose?: () => void
  embedded?: boolean
}

export function PropertyPanel({
  screenName = '001 - Overview',
  description = 'Main dashboard for boiler system monitoring and control.',
  backgroundColor = '#ffffff',
  screenWidth = 1920,
  screenHeight = 1080,
  showGrid = true,
  gridSize = 10,
  gridColor = '#94a3b8',
  snapToGrid = true,
  onScreenChange,
  onClose,
  embedded = false,
}: PropertyPanelProps) {
  const { t } = useTranslation()
  const [activeTab, setActiveTab] = useState<'design' | 'binding' | 'actions' | 'states'>('design')
  const [fillMode, setFillMode] = useState('Fit')

  const handleField = (key: string, val: string | number | boolean) => {
    onScreenChange?.(key, val)
  }

  return (
    <aside className="w-full bg-white border-l border-slate-200 text-slate-800 shadow-xs dark:bg-[#080e1a] dark:border-slate-800/80 dark:text-slate-200 flex flex-col h-full select-none shrink-0 z-20 text-xs">
      {/* 1. TOP 4 TABS: Design | Binding | Actions | States */}
      {!embedded && (
        <div className="flex items-center border-b border-slate-200 bg-slate-50 shrink-0 px-1 dark:border-slate-800/80 dark:bg-[#09101d]">
          {(
            [
              { id: 'design', label: t('designer.properties.design') },
              { id: 'binding', label: t('designer.properties.binding') },
              { id: 'actions', label: t('designer.properties.actions') },
              { id: 'states', label: t('designer.properties.states') },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 py-2.5 text-center font-semibold text-xs transition border-b-2 ${
                activeTab === tab.id
                  ? 'border-blue-600 text-blue-600 bg-blue-50 dark:border-blue-500 dark:text-blue-400 dark:bg-blue-600/10'
                  : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title={t('designer.properties.close')}
              aria-label={t('designer.properties.close')}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <PanelRightClose size={15} aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {activeTab === 'design' ? (
        /* 2. DESIGN PROPERTIES TAB */
        <div className="min-h-0 flex-1 overflow-y-auto p-4 space-y-4 pb-8 sm:pb-10 [padding-bottom:max(2rem,calc(1rem+env(safe-area-inset-bottom,0px)))]">
          {/* Header Title */}
          <div className="font-bold text-sm text-slate-900 dark:text-white tracking-tight">
            {t('designer.properties.screen')}
          </div>

          {/* Screen Name */}
          <Input
            label={t('designer.properties.screenName')}
            value={screenName}
            onChange={(e) => {
              handleField('screenName', e.target.value)
            }}
            className="h-8 text-xs font-medium"
          />

          {/* Description */}
          <Textarea
            label={t('designer.properties.description')}
            value={description}
            onChange={(e) => {
              handleField('description', e.target.value)
            }}
            rows={2}
            className="resize-none text-xs leading-relaxed"
          />

          {/* Background */}
          <ColorInput
            label={t('designer.properties.background')}
            value={backgroundColor}
            onValueChange={(value) => handleField('backgroundColor', value)}
            placeholder="#ffffff"
          />

          {/* Background Image */}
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

          {/* Fill Mode */}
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

          {/* GRID SETTINGS */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800/80 space-y-3">
            <div className="font-bold text-xs text-slate-900 dark:text-white tracking-tight">
              {t('designer.properties.gridSettings')}
            </div>

            {/* Show Grid Switch */}
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-700 dark:text-slate-300">{t('designer.properties.showGrid')}</span>
              <button
                type="button"
                role="switch"
                aria-checked={showGrid}
                aria-label={t('designer.properties.showGrid')}
                onClick={() => {
                  handleField('showGrid', !showGrid)
                }}
                className={`w-9 h-5 rounded-full transition-colors relative p-0.5 ${
                  showGrid ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`w-4 h-4 rounded-full bg-white block transition-transform ${
                    showGrid ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Grid Size & Color */}
            <div className="grid grid-cols-2 gap-2">
              <NumberInput
                label={t('designer.properties.gridSize')}
                value={gridSize}
                min={1}
                max={100}
                step={1}
                unit="px"
                onValueChange={(val) => {
                  handleField('gridSize', val)
                }}
              />
              <ColorInput
                label={t('designer.properties.gridColor')}
                value={gridColor}
                fallbackColor="#94a3b8"
                onValueChange={(value) => handleField('gridColor', value)}
                className="px-2"
              />
            </div>

            {/* Snap to Grid Switch */}
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-700 dark:text-slate-300">{t('designer.properties.snapToGrid')}</span>
              <button
                type="button"
                role="switch"
                aria-checked={snapToGrid}
                aria-label={t('designer.properties.snapToGrid')}
                onClick={() => {
                  handleField('snapToGrid', !snapToGrid)
                }}
                className={`w-9 h-5 rounded-full transition-colors relative p-0.5 ${
                  snapToGrid ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`w-4 h-4 rounded-full bg-white block transition-transform ${
                    snapToGrid ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* CANVAS RESOLUTION */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800/80 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-xs text-slate-900 dark:text-white tracking-tight flex items-center gap-1.5">
                <Monitor size={14} className="text-slate-400" />
                <span>{t('designer.properties.resolution')}</span>
              </span>
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                {screenWidth} × {screenHeight}
              </span>
            </div>

            {/* Preset Selector */}
            <Select
              value={
                RESOLUTION_OPTIONS.find((opt) => opt.width === screenWidth && opt.height === screenHeight)?.label ??
                'custom'
              }
              onValueChange={(val) => {
                if (val === 'custom') return
                const matched = RESOLUTION_OPTIONS.find((opt) => opt.label === val)
                if (matched) {
                  handleField('resolution', matched.label)
                }
              }}
            >
              <SelectTrigger label={t('designer.properties.resolutionPreset')} className="h-8 text-xs">
                <SelectValue placeholder={t('designer.properties.customResolution')} />
              </SelectTrigger>
              <SelectContent className="text-xs">
                <SelectGroup>
                  <SelectLabel className="flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    <Monitor size={12} /> {t('designer.screenProperties.resolutionGroups.desktop')}
                  </SelectLabel>
                  {RESOLUTION_OPTIONS.filter((opt) => opt.category === 'desktop').map((opt) => (
                    <SelectItem key={opt.label} value={opt.label}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
                <SelectSeparator />
                <SelectGroup>
                  <SelectLabel className="flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    <Tablet size={12} /> {t('designer.screenProperties.resolutionGroups.tablet')}
                  </SelectLabel>
                  {RESOLUTION_OPTIONS.filter((opt) => opt.category === 'tablet').map((opt) => (
                    <SelectItem key={opt.label} value={opt.label}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
                <SelectSeparator />
                <SelectGroup>
                  <SelectLabel className="flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    <Smartphone size={12} /> {t('designer.screenProperties.resolutionGroups.mobile')}
                  </SelectLabel>
                  {RESOLUTION_OPTIONS.filter((opt) => opt.category === 'mobile').map((opt) => (
                    <SelectItem key={opt.label} value={opt.label}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
                <SelectSeparator />
                <SelectItem value="custom" disabled>
                  {t('designer.properties.customResolution')}
                </SelectItem>
              </SelectContent>
            </Select>

            {/* Custom Width & Height Inputs */}
            <div className="grid grid-cols-2 gap-2">
              <NumberInput
                label={`${t('designer.properties.width')} (W)`}
                value={screenWidth}
                min={320}
                max={7680}
                step={10}
                unit="px"
                onValueChange={(val) => {
                  handleField('width', val)
                }}
              />
              <NumberInput
                label={`${t('designer.properties.height')} (H)`}
                value={screenHeight}
                min={240}
                max={4320}
                step={10}
                unit="px"
                onValueChange={(val) => {
                  handleField('height', val)
                }}
              />
            </div>
          </div>
        </div>
      ) : activeTab === 'binding' ? (
        /* Binding Tab */
        <div className="min-h-0 flex-1 overflow-y-auto p-4 pb-8 sm:pb-10 [padding-bottom:max(2rem,calc(1rem+env(safe-area-inset-bottom,0px)))] text-xs text-slate-600 dark:text-slate-400 space-y-3">
          <div className="font-bold text-sm text-slate-900 dark:text-white">
            {t('designer.properties.bindingTitle')}
          </div>
          <p className="text-[11px]">{t('designer.properties.bindingDesc')}</p>
          <div className="p-3 rounded-md bg-slate-50 border border-slate-200 space-y-1 dark:bg-[#0b1424] dark:border-slate-800">
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              {t('designer.properties.globalTags')}
            </span>
            <p className="text-[11px] text-slate-500">{t('designer.properties.noTagsBound')}</p>
          </div>
        </div>
      ) : activeTab === 'actions' ? (
        /* Actions Tab */
        <div className="min-h-0 flex-1 overflow-y-auto p-4 pb-8 sm:pb-10 [padding-bottom:max(2rem,calc(1rem+env(safe-area-inset-bottom,0px)))] text-xs text-slate-600 dark:text-slate-400 space-y-3">
          <div className="font-bold text-sm text-slate-900 dark:text-white">
            {t('designer.properties.actionsTitle')}
          </div>
          <p>{t('designer.properties.actionsDesc')}</p>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1 dark:bg-[#0b1424] dark:border-slate-800">
            <span className="font-semibold text-slate-800 dark:text-slate-200">onScreenLoad</span>
            <p className="text-[11px] text-slate-500">{t('designer.properties.onScreenLoadHint')}</p>
          </div>
        </div>
      ) : (
        /* States Tab */
        <div className="min-h-0 flex-1 overflow-y-auto p-4 pb-8 sm:pb-10 [padding-bottom:max(2rem,calc(1rem+env(safe-area-inset-bottom,0px)))] text-xs text-slate-600 dark:text-slate-400 space-y-3">
          <div className="font-bold text-sm text-slate-900 dark:text-white">{t('designer.properties.statesTitle')}</div>
          <p>{t('designer.properties.statesDesc')}</p>
          <div className="p-2.5 rounded bg-blue-50/70 border border-blue-200 flex items-center justify-between text-slate-900 font-medium dark:bg-[#0b1424] dark:border-blue-500/50 dark:text-white">
            <span>{t('designer.properties.normalOperation')}</span>
            <Check size={14} className="text-blue-600 dark:text-blue-400" />
          </div>
        </div>
      )}
    </aside>
  )
}
