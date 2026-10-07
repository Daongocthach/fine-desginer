import { useTranslation } from 'react-i18next'
import { SelectControl } from './InspectorControls'
import { useProjectScreens } from '@/features/screens/hooks'

interface ScreenTargetSelectProps {
  label: string
  value?: string
  onChange: (value: string | undefined) => void
  projectId?: string
}

export function ScreenTargetSelect({ label, value, onChange, projectId }: ScreenTargetSelectProps) {
  const { t } = useTranslation()
  const screensQuery = useProjectScreens(projectId)
  const screens = screensQuery.data ?? []

  const screenExists = !value || screens.some((s) => s.id === value)

  const options = [
    { value: '', label: t('designer.properties.noneOption', '— Chưa chọn —') },
    ...screens.map((s) => ({ value: s.id, label: s.name })),
    ...(!screenExists && value
      ? [{ value, label: `${t('designer.properties.screenDeleted', 'Màn hình không tồn tại')} (${value})` }]
      : []),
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
