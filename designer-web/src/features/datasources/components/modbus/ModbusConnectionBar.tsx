import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Activity, Settings2, X } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/common/components/ui/popover'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'
import type { ModbusStatusView } from '../../hooks/useModbusStatus'
import type { Datasource, ModbusConnectionConfig } from '../../types'
import { modbusApiErrorMessage } from '../../utils/modbus-messages.utils'
import { modbusEndpointLabel } from '../../utils/modbus.utils'
import { STATUS_DOT } from './ModbusManagerDialog.utils'
import { ModbusTestResultView } from './ModbusTestResultView'

interface ModbusConnectionBarProps {
  datasource: Datasource
  config: ModbusConnectionConfig
  status: ModbusStatusView
  canEdit: boolean
  testing: boolean
  testOpen: boolean
  testError: unknown
  onRunTest: () => void
  onHideTest: () => void
  onConfigure?: (datasource: Datasource) => void
}

/** Endpoint, connection status menu (test / configure) and the test result panel. */
export function ModbusConnectionBar({
  datasource,
  config,
  status,
  canEdit,
  testing,
  testOpen,
  testError,
  onRunTest,
  onHideTest,
  onConfigure,
}: ModbusConnectionBarProps) {
  const { t } = useTranslation()
  const [settingsOpen, setSettingsOpen] = useState(false)
  return (
    <>
      {/* Toolbar: endpoint on the left, connection status and settings on the right */}
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-4">
        <span className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground">
          {modbusEndpointLabel(datasource)}
        </span>
        <Popover open={settingsOpen} onOpenChange={setSettingsOpen}>
          <SimpleTooltip content={status.label}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                className="relative"
                aria-label={`${t('modbus.manager.connectionMenu')} · ${status.label}`}
              >
                <Settings2 className="size-4" aria-hidden="true" />
                {STATUS_DOT[status.kind] && (
                  <span
                    aria-hidden="true"
                    className={cn(
                      'absolute top-1 right-1 size-1.5 rounded-full ring-2 ring-background',
                      STATUS_DOT[status.kind],
                    )}
                  />
                )}
              </Button>
            </PopoverTrigger>
          </SimpleTooltip>
          <PopoverContent align="end" className="w-72 space-y-3 p-3">
            <div className="space-y-1.5 text-xs">
              <p className="font-mono text-foreground break-all">{modbusEndpointLabel(datasource)}</p>
              <p className="text-muted-foreground">
                {t('modbus.form.unitShort', { unitId: config.unitId })}
                <span aria-hidden="true"> · </span>
                {t('modbus.manager.pollEvery', { ms: config.pollIntervalMs })}
              </p>
              <p className="flex items-center gap-1.5 text-muted-foreground">
                <span
                  aria-hidden="true"
                  className={cn('size-1.5 shrink-0 rounded-full', STATUS_DOT[status.kind] ?? 'bg-muted-foreground/40')}
                />
                <span className="truncate">{status.label}</span>
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="justify-start"
                disabled={testing}
                onClick={() => {
                  setSettingsOpen(false)
                  onRunTest()
                }}
              >
                <Activity className="size-4" aria-hidden="true" />
                {t('modbus.manager.testConnection')}
              </Button>
              {canEdit && onConfigure && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="justify-start"
                  onClick={() => {
                    setSettingsOpen(false)
                    onConfigure(datasource)
                  }}
                >
                  <Settings2 className="size-4" aria-hidden="true" />
                  {t('modbus.manager.configure')}
                </Button>
              )}
            </div>
          </PopoverContent>
        </Popover>
      </div>

      {testOpen && (
        <div className="relative shrink-0 border-b border-border px-6 py-3">
          <ModbusTestResultView status={status} config={config} className="pr-10" />
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={() => onHideTest()}
            aria-label={t('modbus.manager.hideTest')}
            className="absolute top-1.5 right-7 text-muted-foreground"
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
          {testError != null && (
            <p role="alert" className="mt-1.5 text-xs text-destructive">
              {modbusApiErrorMessage(t, testError, t('modbus.test.failed'))}
            </p>
          )}
        </div>
      )}
    </>
  )
}
