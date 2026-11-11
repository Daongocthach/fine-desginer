import { useTranslation } from 'react-i18next'
import { SelectControl } from './InspectorControls'
import { useProjectScreens } from '@/features/screens/hooks'

interface ScreenTargetSelectProps {
  label: string
  value?: string
  onChange: (value: string | undefined) => void
  projectId?: string
  /** The screen being edited: it cannot be picked (a container of it would embed itself). */
  excludeScreenId?: string
}

export function ScreenTargetSelect({ label, value, onChange, projectId, excludeScreenId }: ScreenTargetSelectProps) {
  const { t } = useTranslation()
  const screensQuery = useProjectScreens(projectId)
  const screens = screensQuery.data ?? []

  const screenExists = !value || screens.some((s) => s.id === value)
  const selectable = screens.filter((s) => s.id !== excludeScreenId)
  // A value that is the excluded screen stays visible (saved before), but says it cannot be used.
  const excludedValue = Boolean(excludeScreenId && value === excludeScreenId)

  const options = [
    { value: '', label: t('designer.properties.noneOption') },
    ...selectable.map((s) => ({ value: s.id, label: s.name })),
    ...(excludedValue ? [{ value: value ?? '', label: t('designer.properties.currentScreenUnavailable') }] : []),
    ...(!screenExists && value ? [{ value, label: `${t('designer.properties.screenDeleted')} (${value})` }] : []),
  ]

  return (
    <SelectControl
      label={label}
      value={value || ''}
      options={options}
      onChange={(nextVal) => onChange(nextVal ? nextVal : undefined)}
      disabled={screensQuery.isLoading}
    />
  )
}
