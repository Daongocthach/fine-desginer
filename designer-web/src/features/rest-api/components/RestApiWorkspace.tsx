import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Inbox, Plus, Search, Trash2 } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { DeleteDatabaseQueryDialog } from '@/features/datasources/components/DeleteDatabaseQueryDialog'
import { useRestApiClient } from '../hooks/useRestApiClient'
import { filterRestFunctions } from '../utils/rest-api-function.utils'
import { RestApiFunctionList } from './RestApiFunctionList'
import { RestRequestBar } from './RestRequestBar'
import { RestRequestTabs } from './RestRequestTabs'
import { RestResponsePanel } from './RestResponsePanel'
import { RestResponseResizer } from './RestResponseResizer'
import { RestSaveDialog } from './RestSaveDialog'

const DEFAULT_RESPONSE_PERCENT = 40
const MIN_RESPONSE_PERCENT = 15
const MAX_RESPONSE_PERCENT = 85

export interface RestApiWorkspaceProps {
  projectId: string
  canEdit: boolean
  initialFunctionId: string | null
}

/** Postman-like client: saved requests on the left; request, parameters and response on the right. */
export function RestApiWorkspace({ projectId, canEdit, initialFunctionId }: RestApiWorkspaceProps) {
  const { t } = useTranslation()
  const client = useRestApiClient({ projectId, canEdit, initialFunctionId })
  const { draft, drafts } = client
  const [search, setSearch] = useState('')
  const [responsePercent, setResponsePercent] = useState(DEFAULT_RESPONSE_PERCENT)
  const splitContainerRef = useRef<HTMLDivElement | null>(null)
  const items = filterRestFunctions(client.functions, search)
  const urlError = client.urlFilled && !client.urlValid ? t('restApi.invalidUrl') : undefined
  const showResponse = Boolean(client.sending || client.result || client.sendError)

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-card">
      <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[240px_minmax(0,1fr)]">
        <aside className="flex min-h-0 flex-col gap-3 border-b border-border bg-muted/30 p-3 max-md:max-h-64 md:border-r md:border-b-0">
          <div className="flex items-center gap-2 px-0.5">
            <h3 className="text-xs font-semibold text-foreground">{t('restApi.requestsTitle')}</h3>
            <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-md bg-muted px-1 text-2xs font-medium tabular-nums text-muted-foreground">
              {client.functions.length}
            </span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full justify-center gap-1.5 border-primary/40 text-primary hover:border-primary/60 hover:bg-primary/5 hover:text-primary"
            onClick={() => client.loadFunction(null)}
          >
            <Plus className="size-4" aria-hidden="true" />
            {t('restApi.newRequest')}
          </Button>
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('restApi.searchPlaceholder')}
            aria-label={t('restApi.searchLabel')}
            startIcon={<Search size={14} className="text-muted-foreground" />}
            className="h-8 bg-card text-xs"
          />
          <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
            {items.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-3 py-8 text-center">
                <Inbox className="size-8 text-muted-foreground/50" aria-hidden="true" />
                <p className="text-xs text-muted-foreground">
                  {search.trim() ? t('restApi.noMatch') : t('restApi.empty')}
                </p>
              </div>
            ) : (
              <RestApiFunctionList items={items} selectedId={client.selectedId} onSelect={client.loadFunction} />
            )}
          </div>
        </aside>
        <section className="flex min-h-0 flex-col bg-card">
          <div className="flex min-h-10 shrink-0 items-center justify-between border-b border-border px-3 py-1.5">
            <span className="truncate text-xs font-semibold text-foreground">
              {client.selected?.name ?? t('restApi.untitled')}
            </span>
            {canEdit && client.selected ? (
              <Button
                size="sm"
                variant="ghost"
                className="h-7 gap-1.5 px-2 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
                disabled={client.deleting}
                onClick={() => client.setConfirmDelete(true)}
              >
                <Trash2 className="size-4" aria-hidden="true" />
                {t('restApi.delete')}
              </Button>
            ) : null}
          </div>
          <RestRequestBar
            method={draft.method}
            url={draft.url}
            urlError={urlError}
            canEdit={canEdit}
            canSend={client.canSend}
            canSave={client.canSave}
            sending={client.sending}
            saving={client.saving}
            dirty={client.dirty}
            saveError={client.saveError}
            onMethodChange={(method) => drafts.update({ method })}
            onUrlChange={drafts.setUrl}
            onSend={client.send}
            onSave={client.save}
            onSaveAs={() => client.setSaveAsOpen(true)}
          />
          <div ref={splitContainerRef} className="flex min-h-0 flex-1 flex-col">
            <RestRequestTabs
              projectId={projectId}
              draft={draft}
              canEdit={canEdit}
              functions={client.functions.filter((item) => item.id !== client.selectedId)}
              varNames={client.varNames}
              headersInvalid={client.headersInvalid}
              snippet={client.snippet}
              onParamsChange={drafts.setParams}
              onHeadersChange={(headers) => drafts.update({ headers })}
              onBodyTypeChange={(bodyType) => drafts.update({ bodyType })}
              onBodyChange={(body) => drafts.update({ body })}
              onFormFieldsChange={(formFields) => drafts.update({ formFields })}
              onAuthChange={drafts.setAuth}
              onSaveRowsChange={(saveToVariables) => drafts.update({ saveToVariables })}
              onVarChange={drafts.setVar}
              className={showResponse ? 'min-h-24 flex-1' : 'min-h-0 flex-1'}
            />
            {showResponse && (
              <>
                <RestResponseResizer
                  percent={responsePercent}
                  minPercent={MIN_RESPONSE_PERCENT}
                  maxPercent={MAX_RESPONSE_PERCENT}
                  defaultPercent={DEFAULT_RESPONSE_PERCENT}
                  containerRef={splitContainerRef}
                  label={t('restApi.resizeResponse')}
                  onResize={setResponsePercent}
                />
                <RestResponsePanel
                  result={client.result}
                  sending={client.sending}
                  error={client.sendError}
                  style={{ height: `${responsePercent}%` }}
                  className="min-h-24 shrink-0 bg-muted/20"
                />
              </>
            )}
          </div>
        </section>
      </div>

      <RestSaveDialog
        open={client.saveAsOpen}
        onOpenChange={client.setSaveAsOpen}
        copy={Boolean(client.selected)}
        initialName={draft.name}
        initialDescription={draft.description}
        existingNames={client.functions.map((item) => item.name)}
        saving={client.saving}
        error={client.saveError}
        onSubmit={client.saveAs}
      />
      <DeleteDatabaseQueryDialog
        name={client.selected?.name ?? ''}
        open={client.confirmDelete}
        onOpenChange={client.setConfirmDelete}
        onConfirm={client.remove}
        translationPrefix="httpApiTags"
      />
    </div>
  )
}
