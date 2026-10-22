import { useTranslation } from 'react-i18next'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { useProjectScreens } from '@/features/screens/hooks'
import {
  DEFAULT_SCREEN_SCALE_MODE,
  isScreenScaleMode,
  SCREEN_SCALE_MODES,
  type ScreenScaleMode,
} from '@/features/runtime/utils/runtime-stage.utils'
import { InspectorSection } from './InspectorSection'
import { WidgetAccessSection } from './WidgetAccessSection'

const NO_MASTER = '__none__'

interface ScreenRuntimeSectionProps {
  projectId?: string
  screenId?: string
  config?: Record<string, unknown>
  onChange: (config: Record<string, unknown>) => void
}

/**
 * Screen settings for operation: the master (frame) screen drawn below this
 * screen (shared header, menu, alarm bar), how the screen fills the window at
 * runtime and the runtime roles that may open it.
 */
export function ScreenRuntimeSection({ projectId, screenId, config = {}, onChange }: ScreenRuntimeSectionProps) {
  const { t } = useTranslation()
  const screensQuery = useProjectScreens(projectId)
  const masterId = typeof config.masterScreenId === 'string' ? config.masterScreenId : ''
  const scaleMode: ScreenScaleMode = isScreenScaleMode(config.scaleMode) ? config.scaleMode : DEFAULT_SCREEN_SCALE_MODE
  // A screen that already uses a master cannot be one (one level only), nor can the screen itself.
  const candidates = (screensQuery.data ?? []).filter(
    (screen) =>
      screen.id !== screenId && !(typeof screen.config?.masterScreenId === 'string' && screen.config.masterScreenId),
  )
  const set = (key: string, value: unknown) => {
    const next = { ...config }
    if (value === undefined) delete next[key]
    else next[key] = value
    onChange(next)
  }

  return (
    <InspectorSection id="screen.runtime" title={t('designer.properties.runtimeSection')}>
      <div className="space-y-2.5">
        <Select
          value={masterId || NO_MASTER}
          onValueChange={(value) => set('masterScreenId', value === NO_MASTER ? undefined : value)}
        >
          <SelectTrigger label={t('designer.properties.masterScreen')} className="h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="text-xs">
            <SelectItem value={NO_MASTER}>{t('designer.properties.masterScreenNone')}</SelectItem>
            {candidates.map((screen) => (
              <SelectItem key={screen.id} value={screen.id}>
                {screen.name}
              </SelectItem>
            ))}
            {masterId && !candidates.some((screen) => screen.id === masterId) && (
              <SelectItem value={masterId} disabled>
                {t('designer.properties.masterScreenMissing')}
              </SelectItem>
            )}
          </SelectContent>
        </Select>
        <Select
          value={scaleMode}
          onValueChange={(value) => set('scaleMode', value === DEFAULT_SCREEN_SCALE_MODE ? undefined : value)}
        >
          <SelectTrigger label={t('designer.properties.runtimeScaleMode')} className="h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="text-xs">
            {SCREEN_SCALE_MODES.map((mode) => (
              <SelectItem key={mode} value={mode}>
                {t(`designer.properties.scaleModes.${mode}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {screenId && (
          <WidgetAccessSection
            subject="screen"
            projectId={projectId}
            widget={{ id: screenId, config }}
            onConfigChange={(patch) => set('access', patch.access)}
          />
        )}
      </div>
    </InspectorSection>
  )
}
