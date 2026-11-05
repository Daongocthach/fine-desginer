import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Activity, Pencil, Plus, Radio, Settings2, Trash2 } from 'lucide-react'
import { confirmDialog } from '@/common/components/feedback/confirm.store'
import { Alert, AlertDescription } from '@/common/components/ui/alert'
import { Button } from '@/common/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/common/components/ui/dialog'
import { toast } from '@/common/components/ui/sonner'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { useDeleteTag, useProjectTags, useTagValues } from '@/features/tags/hooks'
import type { Tag } from '@/features/tags/types'
import { liveValueJson } from '@/features/tags/utils/tag-values.utils'
import { getErrorMessage } from '@/services/api'
import { runConnectionTest } from '../../hooks/useDatasourceMutations'
import type { Datasource } from '../../types'
import { connectionEndpoint } from '../../utils/connection.utils'
import { mqttSettingsOf } from '../../utils/mqtt.mapper'
import { LiveCells } from '../modbus/ModbusTagRow'
import { MqttTagForm } from './MqttTagForm'

interface MqttManagerDialogProps {
  datasource: Datasource | null
  projectId: string
  canEdit: boolean
  onClose: () => void
  /** Opens the connection settings (broker URL, login, QoS). */
  onConfigure: (datasource: Datasource) => void
  onTagDeleted?: (tagId: string) => void
}

/** Tags of an MQTT connection with their live values; tags can be added, edited and deleted. */
export function MqttManagerDialog({ datasource, onClose, ...props }: MqttManagerDialogProps) {
  return (
    <Dialog open={Boolean(datasource)} onOpenChange={(next) => !next && onClose()}>
      {datasource && <MqttManager key={datasource.id} datasource={datasource} onClose={onClose} {...props} />}
    </Dialog>
  )
}

type Editing = { kind: 'add' } | { kind: 'edit'; tag: Tag } | null

function MqttManager({
  datasource,
  projectId,
  canEdit,
  onConfigure,
  onTagDeleted,
}: MqttManagerDialogProps & { datasource: Datasource }) {
  const { t } = useTranslation()
  const [editing, setEditing] = useState<Editing>(null)
  const [testing, setTesting] = useState(false)
  const tagsQuery = useProjectTags(projectId)
  const tags = useMemo(
    () =>
      (tagsQuery.data ?? [])
        .filter((tag) => tag.datasourceId === datasource.id)
        .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)),
    [datasource.id, tagsQuery.data],
  )
  const tagIds = useMemo(() => tags.map((tag) => tag.id), [tags])
  const values = useTagValues(projectId, { mode: 'live', consumer: 'designer', tagIds })
  const connectionError = values.data?.errors.find((error) => error.datasourceId === datasource.id)?.message
  const deleteTag = useDeleteTag()

  const runTest = async () => {
    setTesting(true)
    const outcome = await runConnectionTest(projectId, datasource.id)
    setTesting(false)
    if (outcome.kind === 'connected') toast.success(t('mqtt.manager.testConnected'))
    else if (outcome.kind === 'unsupported') toast.info(t('connections.toast.createdUntestable'))
    else toast.error(t('mqtt.manager.testFailed', { message: outcome.message }))
  }

  const remove = async (tag: Tag) => {
    const confirmed = await confirmDialog({
      title: t('mqtt.manager.deleteTitle'),
      message: t('mqtt.manager.deleteMessage', { name: tag.name }),
      confirmLabel: t('common.delete'),
      destructive: true,
    })
    if (!confirmed) return
    try {
      await deleteTag.mutateAsync({ id: tag.id, projectId })
      onTagDeleted?.(tag.id)
      toast.success(t('designer.dataTab.toast.deleted'))
    } catch (error) {
      toast.error(getErrorMessage(error, t('designer.dataTab.toast.deleteFailed')))
    }
  }

  return (
    <DialogContent className="flex max-h-[92dvh] w-[980px] max-w-[calc(100vw-1.5rem)] flex-col gap-4 overflow-hidden p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 pr-8">
        <div className="min-w-0">
          <DialogTitle className="flex items-center gap-2">
            <Radio size={18} className="shrink-0 text-primary" aria-hidden="true" />
            <span className="truncate">{datasource.name}</span>
          </DialogTitle>
          <DialogDescription className="mt-1 truncate font-mono text-xs">
            {connectionEndpoint(datasource)}
          </DialogDescription>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => void runTest()} disabled={testing}>
            <Activity size={14} aria-hidden="true" />
            {testing ? t('mqtt.manager.testing') : t('mqtt.manager.test')}
          </Button>
          {canEdit && (
            <>
              <Button type="button" variant="outline" size="sm" onClick={() => onConfigure(datasource)}>
                <Settings2 size={14} aria-hidden="true" />
                {t('mqtt.manager.settings')}
              </Button>
              <Button type="button" size="sm" onClick={() => setEditing({ kind: 'add' })} disabled={editing !== null}>
                <Plus size={14} aria-hidden="true" />
                {t('mqtt.tag.add')}
              </Button>
            </>
          )}
        </div>
      </div>

      {connectionError && (
        <Alert variant="warning" role="status" className="py-2">
          <AlertDescription>{connectionError}</AlertDescription>
        </Alert>
      )}

      {editing && (
        <MqttTagForm
          key={editing.kind === 'edit' ? editing.tag.id : 'new'}
          projectId={projectId}
          datasourceId={datasource.id}
          tag={editing.kind === 'edit' ? editing.tag : null}
          onDone={() => setEditing(null)}
        />
      )}

      <div className="min-h-0 flex-1 overflow-auto rounded-xl border border-border">
        {tags.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
            <p className="text-sm font-medium text-foreground">{t('mqtt.manager.emptyTitle')}</p>
            <p className="max-w-md text-xs text-muted-foreground">{t('mqtt.manager.emptyDescription')}</p>
          </div>
        ) : (
          <Table className="min-w-[760px]">
            <TableHeader className="sticky top-0 z-10 bg-background">
              <TableRow>
                <TableHead className="px-3">{t('mqtt.tag.name')}</TableHead>
                <TableHead className="px-3">{t('mqtt.tag.topic')}</TableHead>
                <TableHead className="px-3">{t('mqtt.tag.dataType')}</TableHead>
                <TableHead className="px-3 text-right">{t('mqtt.manager.value')}</TableHead>
                <TableHead className="px-3">{t('mqtt.manager.quality')}</TableHead>
                {canEdit && (
                  <TableHead className="w-20 px-3">
                    <span className="sr-only">{t('mqtt.manager.actions')}</span>
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {tags.map((tag) => {
                const settings = mqttSettingsOf(tag)
                const reading = values.data?.values[tag.id]
                // JSON values are shown as text, their numbers rounded like the other live values.
                const shown =
                  reading && reading.value !== null && typeof reading.value === 'object'
                    ? { ...reading, value: liveValueJson(reading.value) }
                    : reading
                return (
                  <TableRow key={tag.id}>
                    <TableCell className="px-3 py-2.5 align-top">
                      <span className="text-sm font-medium text-foreground">{tag.name}</span>
                      {tag.access && tag.access.toUpperCase() !== 'READ' && (
                        <span className="ml-2 rounded-md border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
                          {t('mqtt.tag.writable')}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="max-w-[280px] px-3 py-2.5 align-top">
                      <SimpleTooltip content={tag.address}>
                        <span className="block truncate font-mono text-xs text-foreground">{tag.address}</span>
                      </SimpleTooltip>
                      {settings.jsonPath && (
                        <span className="block truncate font-mono text-2xs text-muted-foreground">
                          {settings.jsonPath}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="px-3 py-2.5 align-top text-xs text-muted-foreground">
                      {t(`mqtt.dataTypes.${tag.dataType.toUpperCase()}`, { defaultValue: tag.dataType })}
                    </TableCell>
                    <LiveCells reading={shown} unit={tag.unit ?? undefined} />
                    {canEdit && (
                      <TableCell className="px-3 py-2 text-right align-top whitespace-nowrap">
                        <SimpleTooltip content={t('mqtt.manager.editTag', { name: tag.name })}>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => setEditing({ kind: 'edit', tag })}
                            disabled={editing !== null}
                            aria-label={t('mqtt.manager.editTag', { name: tag.name })}
                          >
                            <Pencil size={13} />
                          </Button>
                        </SimpleTooltip>
                        <SimpleTooltip content={t('mqtt.manager.deleteTag', { name: tag.name })}>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => void remove(tag)}
                            aria-label={t('mqtt.manager.deleteTag', { name: tag.name })}
                            className="text-muted-foreground hover:text-destructive"
                          >
                            <Trash2 size={13} />
                          </Button>
                        </SimpleTooltip>
                      </TableCell>
                    )}
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
      </div>
    </DialogContent>
  )
}
