import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Activity } from 'lucide-react'
import { FormErrorAlert } from '@/common/components/form'
import { Button } from '@/common/components/ui/button'
import { Checkbox } from '@/common/components/ui/checkbox'
import { Input } from '@/common/components/ui/input'
import { Label } from '@/common/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import type { Tag } from '@/features/tags/types'
import { MODBUS_AREAS, MODBUS_MAX_ADDRESS, type ModbusArea } from '../../constants/modbus.constants'
import { useModbusTest, useModbusTestResult } from '../../hooks/useModbus'
import { useModbusStatusView } from '../../hooks/useModbusStatus'
import type { Datasource, ModbusTestRequest } from '../../types'
import { modbusApiErrorMessage } from '../../utils/modbus-messages.utils'
import { isBitArea, modbusConfigOf, modbusRangeLabel, parseModbusAddress } from '../../utils/modbus.utils'
import { ModbusTestResultView } from './ModbusTestResultView'

interface ModbusTestSectionProps {
  projectId: string
  datasource: Datasource
  /** Tags of this connection; one of them is read as sample. */
  tags: readonly Tag[]
}

interface AddressProbe {
  enabled: boolean
  area: ModbusArea
  offset: string
  quantity: string
}

/**
 * Explicit connection test. With tags, a chosen tag is read as sample; without
 * tags, TCP is checked and the user may enter one address to read. Nothing is
 * read automatically or scanned.
 */
export function ModbusTestSection({ projectId, datasource, tags }: ModbusTestSectionProps) {
  const { t } = useTranslation()
  const config = modbusConfigOf(datasource)
  const test = useModbusTest(projectId)
  const stored = useModbusTestResult(projectId, datasource.id)
  const [tagId, setTagId] = useState<string>('')
  const [probe, setProbe] = useState<AddressProbe>({ enabled: false, area: 'HR', offset: '0', quantity: '1' })
  const [testedKey, setTestedKey] = useState<string | null>(null)

  const sampleTag = tags.find((tag) => tag.id === tagId) ?? tags[0]
  const offset = Number(probe.offset)
  const quantity = Number(probe.quantity)
  const maxQuantity = isBitArea(probe.area) ? 16 : 10
  const probeError =
    !probe.enabled || tags.length
      ? undefined
      : !Number.isInteger(offset) || offset < 0 || offset > MODBUS_MAX_ADDRESS
        ? t('validation.max', { max: MODBUS_MAX_ADDRESS })
        : !Number.isInteger(quantity) || quantity < 1 || quantity > maxQuantity
          ? t('validation.max', { max: maxQuantity })
          : undefined

  const request: ModbusTestRequest = useMemo(() => {
    if (sampleTag) return { tagId: sampleTag.id }
    if (probe.enabled) return { probe: { area: probe.area, offset, quantity } }
    return {}
  }, [offset, probe.area, probe.enabled, quantity, sampleTag])
  const requestKey = JSON.stringify(request)
  // A result obtained with another sample does not describe this one.
  const result = testedKey === null || testedKey === requestKey ? stored.data : null
  const status = useModbusStatusView(datasource, result, test.isPending)

  const run = () => {
    if (probeError || test.isPending) return
    test.mutate({ datasourceId: datasource.id, request }, { onSuccess: () => setTestedKey(requestKey) })
  }

  return (
    <section aria-labelledby={`modbus-test-${datasource.id}`} className="space-y-3">
      <h3 id={`modbus-test-${datasource.id}`} className="text-xs font-semibold text-foreground">
        {t('modbus.test.title')}
      </h3>
      {tags.length > 0 ? (
        <div className="space-y-1.5">
          <Label htmlFor={`modbus-sample-${datasource.id}`}>{t('modbus.test.sampleTag')}</Label>
          <Select value={sampleTag?.id ?? ''} onValueChange={setTagId}>
            <SelectTrigger id={`modbus-sample-${datasource.id}`} hint={t('modbus.test.sampleTagHint')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {tags.map((tag) => {
                const address = parseModbusAddress(tag.address)
                return (
                  <SelectItem key={tag.id} value={tag.id}>
                    {tag.name}
                    {address && (
                      <span className="ml-2 font-mono text-[11px] text-muted-foreground">
                        {modbusRangeLabel(address.area, address.offset, tag.dataType.toUpperCase() as never)}
                      </span>
                    )}
                  </SelectItem>
                )
              })}
            </SelectContent>
          </Select>
        </div>
      ) : (
        <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-3">
          <div className="flex items-start gap-2">
            <Checkbox
              id={`modbus-probe-${datasource.id}`}
              checked={probe.enabled}
              onCheckedChange={(checked) => setProbe((current) => ({ ...current, enabled: checked === true }))}
              className="mt-0.5"
            />
            <div className="min-w-0">
              <Label htmlFor={`modbus-probe-${datasource.id}`}>{t('modbus.test.probeToggle')}</Label>
              <p className="text-[11px] text-muted-foreground">{t('modbus.test.probeHint')}</p>
            </div>
          </div>
          {probe.enabled && (
            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1.5">
                <Label htmlFor={`modbus-probe-area-${datasource.id}`}>{t('modbus.tag.area')}</Label>
                <Select
                  value={probe.area}
                  onValueChange={(area) => setProbe((current) => ({ ...current, area: area as ModbusArea }))}
                >
                  <SelectTrigger id={`modbus-probe-area-${datasource.id}`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MODBUS_AREAS.map((area) => (
                      <SelectItem key={area} value={area}>
                        {t(`modbus.areas.${area}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Input
                id={`modbus-probe-offset-${datasource.id}`}
                label={t('modbus.tag.offset')}
                type="number"
                inputMode="numeric"
                min={0}
                max={MODBUS_MAX_ADDRESS}
                value={probe.offset}
                onChange={(event) => setProbe((current) => ({ ...current, offset: event.target.value }))}
                className="font-mono"
              />
              <Input
                id={`modbus-probe-quantity-${datasource.id}`}
                label={t('modbus.reader.quantity')}
                type="number"
                inputMode="numeric"
                min={1}
                max={maxQuantity}
                value={probe.quantity}
                onChange={(event) => setProbe((current) => ({ ...current, quantity: event.target.value }))}
                className="font-mono"
              />
            </div>
          )}
          {probeError && (
            <p role="alert" className="text-xs text-destructive">
              {probeError}
            </p>
          )}
        </div>
      )}

      <ModbusTestResultView status={status} config={config} />
      <FormErrorAlert
        message={test.error ? modbusApiErrorMessage(t, test.error, t('modbus.test.failed')) : undefined}
      />
      <Button
        type="button"
        variant="outline"
        onClick={run}
        disabled={test.isPending || Boolean(probeError)}
        className="w-full"
      >
        <Activity aria-hidden="true" />
        {test.isPending ? t('modbus.status.testing') : t('modbus.test.run')}
      </Button>
    </section>
  )
}
