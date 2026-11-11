import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { Textarea } from '@/common/components/ui/textarea'
import { REST_BODY_TYPES } from '../constants/rest-api.constants'
import { toRestBodyType } from '../utils/rest-api-draft.utils'
import { formatJsonText } from '../utils/rest-api-response.utils'
import type { RestBodyType, RestMethod, RestRow } from '../types/rest-api.types'
import { RestKeyValueTable } from './RestKeyValueTable'

export interface RestBodyEditorProps {
  bodyType: RestBodyType
  body: string
  formFields: RestRow[]
  method: RestMethod
  disabled: boolean
  onBodyTypeChange: (bodyType: RestBodyType) => void
  onBodyChange: (body: string) => void
  onFormFieldsChange: (rows: RestRow[]) => void
}

/** Request body: the kind select, then a JSON/text textarea or a key/value table for the form kinds. GET sends none, so everything is off for it. */
export function RestBodyEditor({
  bodyType,
  body,
  formFields,
  method,
  disabled,
  onBodyTypeChange,
  onBodyChange,
  onFormFieldsChange,
}: RestBodyEditorProps) {
  const { t } = useTranslation()
  const [formatFailed, setFormatFailed] = useState(false)
  const noBody = method === 'GET'
  const off = disabled || noBody
  const format = () => {
    const formatted = formatJsonText(body)
    if (formatted === null) setFormatFailed(true)
    else {
      setFormatFailed(false)
      onBodyChange(formatted)
    }
  }
  return (
    <div className="space-y-3">
      {noBody && (
        <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          {t('restApi.bodyNoGet')}
        </p>
      )}
      <Select value={bodyType} onValueChange={(value) => onBodyTypeChange(toRestBodyType(value))} disabled={off}>
        <SelectTrigger aria-label={t('restApi.bodyTypeLabel')} className="w-64">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {REST_BODY_TYPES.map((kind) => (
            <SelectItem key={kind} value={kind}>
              {t(`restApi.bodyTypes.${kind}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {bodyType === 'raw' && (
        <div className="space-y-1.5">
          <div className="flex justify-end">
            <Button type="button" variant="ghost" size="sm" disabled={off || !body.trim()} onClick={format}>
              {t('restApi.formatJson')}
            </Button>
          </div>
          <Textarea
            value={body}
            rows={12}
            spellCheck={false}
            disabled={off}
            aria-label={t('restApi.tabs.body')}
            placeholder='{"name": "{{name}}", "qty": {{qty}}}'
            error={formatFailed ? t('restApi.bodyInvalidJson') : undefined}
            className="bg-muted/40 font-mono text-xs leading-5"
            onChange={(event) => {
              setFormatFailed(false)
              onBodyChange(event.target.value)
            }}
          />
        </div>
      )}
      {(bodyType === 'form-data' || bodyType === 'urlencoded') && (
        <>
          <p className="text-xs text-muted-foreground">{t('restApi.bodyFormHint')}</p>
          <RestKeyValueTable rows={formFields} onChange={onFormFieldsChange} disabled={off} />
        </>
      )}
      {bodyType === 'none' && (
        <p className="rounded-lg border border-dashed border-border py-8 text-center text-xs text-muted-foreground">
          {t('restApi.bodyNone')}
        </p>
      )}
    </div>
  )
}
