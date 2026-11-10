import { useTranslation } from 'react-i18next'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Dialog, DialogBar, DialogContent } from '@/common/components/ui/dialog'
import { DeleteDatabaseQueryDialog } from '@/features/datasources/components/DeleteDatabaseQueryDialog'
import { useRestApiClient } from '../hooks/useRestApiClient'
import { RestApiFunctionList } from './RestApiFunctionList'
import { RestRequestBar } from './RestRequestBar'
import { RestRequestTabs } from './RestRequestTabs'
import { RestResponsePanel } from './RestResponsePanel'
import { RestSaveDialog } from './RestSaveDialog'

export interface RestApiClientDialogProps {
  projectId: string
  canEdit: boolean
  initialFunctionId: string | null
  onClose: () => void
}

/** Postman-like client: saved requests on the left; request, parameters and response on the right. */
export function RestApiClientDialog({ projectId, canEdit, initialFunctionId, onClose }: RestApiClientDialogProps) {
  const { t } = useTranslation()
  const client = useRestApiClient({ projectId, canEdit, initialFunctionId })
  const { draft, drafts } = client
  const urlError = client.urlFilled && !client.urlValid ? t('restApi.invalidUrl') : undefined

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        className="flex h-[min(820px,calc(100dvh-32px))] w-[min(1280px,calc(100vw-32px))] max-w-none flex-col gap-0 overflow-hidden rounded-xl border border-border bg-card p-0 shadow-xl"
      >
        <DialogBar
          title={t('restApi.dialogTitle')}
          onClose={onClose}
          actions={
            canEdit && client.selected ? (
              <Button
                size="sm"
                variant="ghost"
                className="text-destructive hover:text-destructive"
                disabled={client.deleting}
                onClick={() => client.setConfirmDelete(true)}
              >
                <Trash2 className="size-4" aria-hidden="true" />
                {t('restApi.delete')}
              </Button>
            ) : undefined
          }
        />
        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[220px_minmax(0,1fr)]">
          <aside className="flex min-h-0 flex-col gap-2 border-b border-border p-2 max-md:max-h-44 md:border-r md:border-b-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full gap-1.5"
              onClick={() => client.loadFunction(null)}
            >
              <Plus className="size-4" aria-hidden="true" />
              {t('restApi.newRequest')}
            </Button>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <RestApiFunctionList
                items={client.functions}
                selectedId={client.selectedId}
                onSelect={client.loadFunction}
              />
            </div>
          </aside>
          <section className="flex min-h-0 flex-col">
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
            <RestRequestTabs
              draft={draft}
              canEdit={canEdit}
              varNames={client.varNames}
              headersInvalid={client.headersInvalid}
              snippet={client.snippet}
              onParamsChange={drafts.setParams}
              onHeadersChange={(headers) => drafts.update({ headers })}
              onBodyTypeChange={(bodyType) => drafts.update({ bodyType })}
              onBodyChange={(body) => drafts.update({ body })}
              onFormFieldsChange={(formFields) => drafts.update({ formFields })}
              onVarChange={drafts.setVar}
              className="min-h-0 flex-1"
            />
            <RestResponsePanel
              result={client.result}
              sending={client.sending}
              error={client.sendError}
              className="h-[40%] min-h-48 shrink-0 border-t border-border"
            />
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
      </DialogContent>
    </Dialog>
  )
}
