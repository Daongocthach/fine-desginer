import type { KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Send } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { Spinner } from '@/common/components/ui/spinner'
import { cn } from '@/utils/cn'
import { REST_METHOD_TEXT_CLASS, REST_METHODS } from '../constants/rest-api.constants'
import { toRestMethod } from '../utils/rest-api-draft.utils'
import type { RestMethod } from '../types/rest-api.types'

export interface RestRequestBarProps {
  method: RestMethod
  url: string
  urlError?: string
  canEdit: boolean
  canSend: boolean
  canSave: boolean
  sending: boolean
  saving: boolean
  dirty: boolean
  saveError?: string
  onMethodChange: (method: RestMethod) => void
  onUrlChange: (url: string) => void
  onSend: () => void
  onSave: () => void
  onSaveAs: () => void
}

/** Method, URL and the actions: Send, Save and Save as. */
export function RestRequestBar({
  method,
  url,
  urlError,
  canEdit,
  canSend,
  canSave,
  sending,
  saving,
  dirty,
  saveError,
  onMethodChange,
  onUrlChange,
  onSend,
  onSave,
  onSaveAs,
}: RestRequestBarProps) {
  const { t } = useTranslation()
  const onEnter = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && canSend) onSend()
  }
  return (
    <div className="space-y-2 border-b border-border p-3">
      <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-border bg-card p-1.5 shadow-2xs transition-colors focus-within:border-primary/60">
        <Select value={method} onValueChange={(value) => onMethodChange(toRestMethod(value))} disabled={!canEdit}>
          <SelectTrigger
            aria-label={t('restApi.methodLabel')}
            className={cn(
              'w-[104px] shrink-0 border-transparent bg-muted/60 font-mono text-xs font-semibold shadow-none hover:border-transparent hover:bg-muted',
              REST_METHOD_TEXT_CLASS[method],
            )}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {REST_METHODS.map((item) => (
              <SelectItem
                key={item}
                value={item}
                className={cn('font-mono font-semibold', REST_METHOD_TEXT_CLASS[item])}
              >
                {item}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          value={url}
          onChange={(event) => onUrlChange(event.target.value)}
          onKeyDown={onEnter}
          placeholder={t('restApi.urlPlaceholder')}
          aria-label={t('restApi.urlLabel')}
          error={urlError}
          disabled={!canEdit}
          containerClassName="min-w-48 flex-1"
          className="h-9 min-w-48 flex-1 border-transparent bg-transparent font-mono text-sm shadow-none hover:border-transparent hover:bg-transparent focus-visible:bg-transparent"
        />
        <div className="flex items-center gap-1.5">
          <Button type="button" onClick={onSend} disabled={!canSend} className="min-w-24 gap-1.5 px-4">
            {sending ? <Spinner className="size-3.5" /> : <Send className="size-3.5" aria-hidden="true" />}
            {sending ? t('restApi.sending') : t('restApi.send')}
          </Button>
          <Button type="button" variant="secondary" onClick={onSave} disabled={!canSave || saving}>
            {t('restApi.save')}
            {dirty && <span className="ml-1 size-1.5 rounded-full bg-primary" aria-label={t('restApi.unsaved')} />}
          </Button>
          <Button type="button" variant="outline" onClick={onSaveAs} disabled={!canSave || saving}>
            {t('restApi.saveAs')}
          </Button>
        </div>
      </div>
      {saveError && (
        <p role="alert" className="text-xs text-destructive">
          {saveError}
        </p>
      )}
    </div>
  )
}
