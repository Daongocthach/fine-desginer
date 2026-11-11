import { useTranslation } from 'react-i18next'
import type { SavedVariableResult } from '../types/rest-api.types'

/** "Đã lưu vào biến: a, b" after a call; each failed line in destructive colour. Renders nothing without lines. */
export function RestSavedVariablesLine({ items }: { items?: readonly SavedVariableResult[] }) {
  const { t } = useTranslation()
  if (!items || items.length === 0) return null
  const saved = items.filter((item) => item.ok).map((item) => item.variable)
  const failed = items.filter((item) => !item.ok)
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border px-4 py-2 text-xs">
      {saved.length > 0 && (
        <span className="text-muted-foreground">{t('restApi.savedVariables', { names: saved.join(', ') })}</span>
      )}
      {failed.map((item) => (
        <span key={item.variable} role="alert" className="text-destructive">
          {item.error
            ? t('restApi.savedVariableFailedWith', { name: item.variable, error: item.error })
            : t('restApi.savedVariableFailed', { name: item.variable })}
        </span>
      ))}
    </div>
  )
}
