import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/common/components/ui/tabs'
import { cn } from '@/utils/cn'
import { REST_TAB_TRIGGER_CLASS, REST_TABS_LIST_CLASS } from '../constants'
import type { RestBodyType, RestDraft, RestRow } from '../types/rest-api.types'
import { RestBodyEditor } from './RestBodyEditor'
import { RestKeyValueTable } from './RestKeyValueTable'
import { RestScriptSnippet } from './RestScriptSnippet'
import { RestVarsEditor } from './RestVarsEditor'

export interface RestRequestTabsProps {
  draft: RestDraft
  canEdit: boolean
  varNames: readonly string[]
  headersInvalid: boolean
  snippet: string
  onParamsChange: (rows: RestRow[]) => void
  onHeadersChange: (rows: RestRow[]) => void
  onBodyTypeChange: (bodyType: RestBodyType) => void
  onBodyChange: (body: string) => void
  onFormFieldsChange: (rows: RestRow[]) => void
  onVarChange: (name: string, value: string) => void
  className?: string
}

/** Params, Headers, Body and Variables of the request. */
export function RestRequestTabs({
  draft,
  canEdit,
  varNames,
  headersInvalid,
  snippet,
  onParamsChange,
  onHeadersChange,
  onBodyTypeChange,
  onBodyChange,
  onFormFieldsChange,
  onVarChange,
  className,
}: RestRequestTabsProps) {
  const { t } = useTranslation()
  const [tab, setTab] = useState('params')
  return (
    <Tabs value={tab} onValueChange={setTab} className={cn('flex flex-col', className)}>
      <TabsList className={REST_TABS_LIST_CLASS}>
        <TabsTrigger value="params" className={REST_TAB_TRIGGER_CLASS}>
          {t('restApi.tabs.params')}
        </TabsTrigger>
        <TabsTrigger value="headers" className={REST_TAB_TRIGGER_CLASS}>
          {t('restApi.tabs.headers')}
        </TabsTrigger>
        <TabsTrigger value="body" className={REST_TAB_TRIGGER_CLASS}>
          {t('restApi.tabs.body')}
        </TabsTrigger>
        <TabsTrigger value="vars" className={REST_TAB_TRIGGER_CLASS}>
          {t('restApi.tabs.vars')}
        </TabsTrigger>
      </TabsList>
      <TabsContent value="params" className="min-h-0 flex-1 overflow-y-auto p-3">
        <RestKeyValueTable rows={draft.params} onChange={onParamsChange} disabled={!canEdit} />
      </TabsContent>
      <TabsContent value="headers" className="min-h-0 flex-1 overflow-y-auto p-3">
        <RestKeyValueTable rows={draft.headers} onChange={onHeadersChange} disabled={!canEdit} />
        {headersInvalid && (
          <p role="alert" className="mt-2 text-xs text-destructive">
            {t('restApi.headersInvalid')}
          </p>
        )}
      </TabsContent>
      <TabsContent value="body" className="min-h-0 flex-1 overflow-y-auto p-3">
        <RestBodyEditor
          bodyType={draft.bodyType}
          body={draft.body}
          formFields={draft.formFields}
          method={draft.method}
          disabled={!canEdit}
          onBodyTypeChange={onBodyTypeChange}
          onBodyChange={onBodyChange}
          onFormFieldsChange={onFormFieldsChange}
        />
      </TabsContent>
      <TabsContent value="vars" className="min-h-0 flex-1 overflow-y-auto p-3">
        <RestVarsEditor names={varNames} values={draft.vars} disabled={!canEdit} onChange={onVarChange} />
        <RestScriptSnippet snippet={snippet} />
      </TabsContent>
    </Tabs>
  )
}
