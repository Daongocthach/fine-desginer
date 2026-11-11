import { useTranslation } from 'react-i18next'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import type { HttpApiAuth } from '@/features/datasources/services/http-api.service'
import type { RestFunction, RestSaveRow } from '../types/rest-api.types'
import { RestBearerSettings } from './RestBearerSettings'
import { RestSaveVariablesEditor } from './RestSaveVariablesEditor'

const AUTH_TYPES: readonly HttpApiAuth['type'][] = ['none', 'bearer']

export interface RestAuthTabProps {
  projectId: string
  auth: HttpApiAuth
  saveRows: readonly RestSaveRow[]
  /** Saved functions that may be chosen as login or refresh: the open one is left out. */
  functions: readonly RestFunction[]
  canEdit: boolean
  onAuthChange: (patch: Partial<HttpApiAuth>) => void
  onSaveRowsChange: (rows: RestSaveRow[]) => void
}

/** Auth of the function (none or bearer token) and the "Lưu vào biến" lines below it. */
export function RestAuthTab({
  projectId,
  auth,
  saveRows,
  functions,
  canEdit,
  onAuthChange,
  onSaveRowsChange,
}: RestAuthTabProps) {
  const { t } = useTranslation()
  const disabled = !canEdit
  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <Select
          value={auth.type}
          onValueChange={(type) => onAuthChange({ type: type as HttpApiAuth['type'] })}
          disabled={disabled}
        >
          <SelectTrigger id="rest-auth-type" label={t('restApi.auth.typeLabel')} className="h-9 max-w-xs text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="rounded-xl">
            {AUTH_TYPES.map((type) => (
              <SelectItem key={type} value={type} className="rounded-lg text-xs">
                {t(`restApi.auth.types.${type}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {auth.type === 'bearer' && (
          <RestBearerSettings
            projectId={projectId}
            auth={auth}
            functions={functions}
            disabled={disabled}
            onChange={onAuthChange}
          />
        )}
      </div>

      <section className="space-y-3 border-t border-border pt-4" aria-labelledby="rest-save-title">
        <h4 id="rest-save-title" className="text-xs font-semibold text-foreground">
          {t('restApi.saveToVariables.title')}
        </h4>
        <RestSaveVariablesEditor
          projectId={projectId}
          rows={saveRows}
          disabled={disabled}
          onChange={onSaveRowsChange}
        />
      </section>
    </div>
  )
}
