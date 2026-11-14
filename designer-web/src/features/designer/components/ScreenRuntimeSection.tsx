import { useTranslation } from 'react-i18next'
import { SelectControl } from './inspector/InspectorControls'
import { useProjectScreens } from '@/features/screens/hooks'
import {
  DEFAULT_SCREEN_SCALE_MODE,
  isScreenScaleMode,
  SCREEN_SCALE_MODES,
  type ScreenScaleMode,
} from '@/features/runtime/utils/runtime-stage.utils'
import { InspectorFlatSection } from './InspectorSection'

const NO_MASTER = '__none__'
/** No theme of its own: the screen follows the project settings. */
const PROJECT_THEME = '__project__'

interface ScreenRuntimeSectionProps {
  projectId?: string
  screenId?: string
  config?: Record<string, unknown>
  onChange: (config: Record<string, unknown>) => void
  /** A popup screen opens over another screen: no master, no window scaling of its own. */
  popup?: boolean
}

/**
 * Screen settings for operation: the master (frame) screen drawn below this
 * screen (shared header, menu, alarm bar), how the screen fills the window at
 * runtime.
 */
export function ScreenRuntimeSection({
  projectId,
  screenId,
  config = {},
  onChange,
  popup = false,
}: ScreenRuntimeSectionProps) {
  const { t } = useTranslation()
  const screensQuery = useProjectScreens(projectId)
  const masterId = typeof config.masterScreenId === 'string' ? config.masterScreenId : ''
  const scaleMode: ScreenScaleMode = isScreenScaleMode(config.scaleMode) ? config.scaleMode : DEFAULT_SCREEN_SCALE_MODE
  // A screen that already uses a master cannot be one (one level only), nor can the screen itself.
  const candidates = (screensQuery.data ?? []).filter(
    (screen) =>
      screen.type !== 'POPUP' &&
      screen.id !== screenId &&
      !(typeof screen.config?.masterScreenId === 'string' && screen.config.masterScreenId),
  )
  const set = (key: string, value: unknown) => {
    const next = { ...config }
    if (value === undefined) delete next[key]
    else next[key] = value
    onChange(next)
  }

  return (
    <InspectorFlatSection title={t('designer.properties.runtimeSection')} id="screen.runtime">
      <SelectControl
        label={t('designerHeader.theme')}
        value={config.theme === 'dark' || config.theme === 'light' ? config.theme : PROJECT_THEME}
        onChange={(value) => set('theme', value === PROJECT_THEME ? undefined : value)}
        options={[
          { value: PROJECT_THEME, label: t('designerHeader.themeProject') },
          { value: 'light', label: t('designerHeader.themeLight') },
          { value: 'dark', label: t('designerHeader.themeDark') },
        ]}
      />
      {!popup && (
        <>
          <SelectControl
            label={t('designer.properties.masterScreen')}
            value={masterId || NO_MASTER}
            onChange={(value) => set('masterScreenId', value === NO_MASTER ? undefined : value)}
            options={[
              { value: NO_MASTER, label: t('designer.properties.masterScreenNone') },
              ...candidates.map((screen) => ({ value: screen.id, label: screen.name })),
              ...(masterId && !candidates.some((screen) => screen.id === masterId)
                ? [{ value: masterId, label: t('designer.properties.masterScreenMissing'), disabled: true }]
                : []),
            ]}
          />
          <SelectControl
            label={t('designer.properties.runtimeScaleMode')}
            value={scaleMode}
            onChange={(value) => set('scaleMode', value === DEFAULT_SCREEN_SCALE_MODE ? undefined : value)}
            options={SCREEN_SCALE_MODES.map((mode) => ({
              value: mode,
              label: t(`designer.properties.scaleModes.${mode}`),
            }))}
          />
        </>
      )}
    </InspectorFlatSection>
  )
}
