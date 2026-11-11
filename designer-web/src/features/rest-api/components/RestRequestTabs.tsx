import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/common/components/ui/tabs'
import { cn } from '@/utils/cn'
import { REST_TAB_COUNT_CLASS, REST_TAB_TRIGGER_CLASS, REST_TABS_LIST_CLASS } from '../constants'
import type { HttpApiAuth } from '@/features/datasources/services/http-api.service'
import type { RestBodyType, RestDraft, RestFunction, RestRow, RestSaveRow } from '../types/rest-api.types'
import { RestAuthTab } from './RestAuthTab'
import { RestBodyEditor } from './RestBodyEditor'
import { RestKeyValueTable } from './RestKeyValueTable'
import { RestScriptSnippet } from './RestScriptSnippet'
import { RestVarsEditor } from './RestVarsEditor'

export interface RestRequestTabsProps {
  projectId: string
  draft: RestDraft
  canEdit: boolean
  /** Saved functions that the Auth tab may pick as login or refresh (the open one excluded). */
  functions: readonly RestFunction[]
  varNames: readonly string[]
  headersInvalid: boolean
  snippet: string
  onParamsChange: (rows: RestRow[]) => void
  onHeadersChange: (rows: RestRow[]) => void
  onBodyTypeChange: (bodyType: RestBodyType) => void
  onBodyChange: (body: string) => void
  onFormFieldsChange: (rows: RestRow[]) => void
  onAuthChange: (patch: Partial<HttpApiAuth>) => void
  onSaveRowsChange: (rows: RestSaveRow[]) => void
  onVarChange: (name: string, value: string) => void
  className?: string
}

/** Enabled lines with a key: the ones that reach the request. */
function countActiveRows(rows: readonly RestRow[]): number {
  return rows.filter((row) => row.enabled && row.key.trim() !== '').length
}

/** Params, Headers, Body, Auth and Variables of the request. */
export function RestRequestTabs({
  projectId,
  draft,
  canEdit,
  functions,
  varNames,
  headersInvalid,
  snippet,
  onParamsChange,
  onHeadersChange,
  onBodyTypeChange,
  onBodyChange,
  onFormFieldsChange,
  onAuthChange,
  onSaveRowsChange,
  onVarChange,
  className,
}: RestRequestTabsProps) {
  const { t } = useTranslation()
  const [tab, setTab] = useState('params')
  const activeParams = countActiveRows(draft.params)
  const activeHeaders = countActiveRows(draft.headers)
  return (
    <Tabs value={tab} onValueChange={setTab} className={cn('flex flex-col', className)}>
      <TabsList className={REST_TABS_LIST_CLASS}>
        <TabsTrigger value="params" className={REST_TAB_TRIGGER_CLASS}>
          {t('restApi.tabs.params')}
          {activeParams > 0 && <span className={REST_TAB_COUNT_CLASS}>{activeParams}</span>}
        </TabsTrigger>
        <TabsTrigger value="headers" className={REST_TAB_TRIGGER_CLASS}>
          {t('restApi.tabs.headers')}
          {activeHeaders > 0 && <span className={REST_TAB_COUNT_CLASS}>{activeHeaders}</span>}
        </TabsTrigger>
        <TabsTrigger value="body" className={REST_TAB_TRIGGER_CLASS}>
          {t('restApi.tabs.body')}
          <span className="text-2xs font-normal text-muted-foreground">{draft.bodyType}</span>
        </TabsTrigger>
        <TabsTrigger value="auth" className={REST_TAB_TRIGGER_CLASS}>
          {t('restApi.tabs.auth')}
          <span className="text-2xs font-normal text-muted-foreground">
            {t(`restApi.auth.types.${draft.auth.type}`)}
          </span>
        </TabsTrigger>
        <TabsTrigger value="vars" className={REST_TAB_TRIGGER_CLASS}>
          {t('restApi.tabs.vars')}
        </TabsTrigger>
      </TabsList>
      <TabsContent value="params" className="min-h-0 flex-1 overflow-y-auto p-4">
        <RestKeyValueTable rows={draft.params} onChange={onParamsChange} disabled={!canEdit} />
      </TabsContent>
      <TabsContent value="headers" className="min-h-0 flex-1 overflow-y-auto p-4">
        <RestKeyValueTable rows={draft.headers} onChange={onHeadersChange} disabled={!canEdit} />
        {headersInvalid && (
          <p role="alert" className="mt-2 text-xs text-destructive">
            {t('restApi.headersInvalid')}
          </p>
        )}
      </TabsContent>
      <TabsContent value="body" className="min-h-0 flex-1 overflow-y-auto p-4">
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
      <TabsContent value="auth" className="min-h-0 flex-1 overflow-y-auto p-4">
        <RestAuthTab
          projectId={projectId}
          auth={draft.auth}
          saveRows={draft.saveToVariables}
          functions={functions}
          canEdit={canEdit}
          onAuthChange={onAuthChange}
          onSaveRowsChange={onSaveRowsChange}
        />
      </TabsContent>
      <TabsContent value="vars" className="min-h-0 flex-1 overflow-y-auto p-4">
        <RestVarsEditor names={varNames} values={draft.vars} disabled={!canEdit} onChange={onVarChange} />
        <RestScriptSnippet snippet={snippet} />
      </TabsContent>
    </Tabs>
  )
}
