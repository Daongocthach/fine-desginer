import { WORKSPACE_DIALOG_SIZE } from '@/common/components/ui/dialog-sizes'
import { cn } from '@/utils/cn'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Activity, Pencil, Plus, Radio, Settings2, Trash2 } from 'lucide-react'
import { confirmDialog } from '@/common/components/feedback/confirm.store'
import { Alert, AlertDescription } from '@/common/components/ui/alert'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Dialog, DialogBar, DialogContent } from '@/common/components/ui/dialog'
import { Popover, PopoverContent, PopoverTrigger } from '@/common/components/ui/popover'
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
  const [settingsOpen, setSettingsOpen] = useState(false)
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
    <DialogContent
      showCloseButton={false}
      aria-describedby={undefined}
      className={cn(WORKSPACE_DIALOG_SIZE, 'flex flex-col gap-0 overflow-hidden p-0')}
    >
      <DialogBar
        title={
          <span className="flex min-w-0 items-center gap-2">
            <Radio size={18} className="shrink-0 text-primary" aria-hidden="true" />
            <span className="truncate">{datasource.name}</span>
          </span>
        }
        actions={
          <>
            <Button type="button" variant="outline" size="sm" onClick={() => void runTest()} disabled={testing}>
              <Activity size={14} aria-hidden="true" />
              {testing ? t('mqtt.manager.testing') : t('mqtt.manager.test')}
            </Button>
            {canEdit && (
              <Button type="button" size="sm" onClick={() => setEditing({ kind: 'add' })} disabled={editing !== null}>
                <Plus size={14} aria-hidden="true" />
                {t('mqtt.tag.add')}
              </Button>
            )}
          </>
        }
      />

      {/* Toolbar: broker endpoint on the left, connection settings on the right */}
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-4">
        <span className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground">
          {connectionEndpoint(datasource)}
        </span>
        {canEdit && (
          <Popover open={settingsOpen} onOpenChange={setSettingsOpen}>
            <SimpleTooltip content={t('common.settings')}>
              <PopoverTrigger asChild>
                <Button type="button" variant="outline" size="icon-sm" aria-label={t('common.settings')}>
                  <Settings2 size={14} aria-hidden="true" />
                </Button>
              </PopoverTrigger>
            </SimpleTooltip>
            <PopoverContent align="end" className="w-64 p-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full justify-start"
                onClick={() => {
                  setSettingsOpen(false)
                  onConfigure(datasource)
                }}
              >
                <Settings2 size={14} aria-hidden="true" />
                {t('mqtt.manager.settings')}
              </Button>
            </PopoverContent>
          </Popover>
        )}
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-4 p-4">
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

        {tags.length === 0 ? (
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 rounded-lg border border-border bg-card px-6 py-12 text-center">
            <p className="text-sm font-medium text-foreground">{t('mqtt.manager.emptyTitle')}</p>
            <p className="max-w-md text-xs text-muted-foreground">{t('mqtt.manager.emptyDescription')}</p>
          </div>
        ) : (
          <Table className="min-w-[760px]">
              <TableHeader className="sticky top-0 z-10 bg-card [&_tr]:bg-primary/10">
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
                          <Badge variant="primary" className="ml-2">
                            {t('mqtt.tag.writable')}
                          </Badge>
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
