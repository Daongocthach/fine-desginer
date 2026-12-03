import { ChevronDown, ChevronRight } from 'lucide-react'
import { Controller, type UseFormReturn } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/common/components/ui/collapsible'
import { Input } from '@/common/components/ui/input'
import { Label } from '@/common/components/ui/label'
import { Switch } from '@/common/components/ui/switch'
import { useFieldError } from '@/common/components/form/useFieldError'
import type { DatabaseConnectionFormValues } from '../schemas'

interface DatabaseConnectionAdvancedSettingsProps {
  form: UseFormReturn<DatabaseConnectionFormValues>
  open: boolean
  onOpenChange: (open: boolean) => void
  tlsEnabled: boolean
  tlsVerifyCertificate: boolean
}

/** Collapsible TLS and timeout settings of step 2. */
export function DatabaseConnectionAdvancedSettings({
  form,
  open: advancedOpen,
  onOpenChange: setAdvancedOpen,
  tlsEnabled,
  tlsVerifyCertificate,
}: DatabaseConnectionAdvancedSettingsProps) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const {
    register,
    control,
    setValue,
    formState: { errors },
  } = form
  return (
    <Collapsible open={advancedOpen} onOpenChange={setAdvancedOpen} className="rounded-lg border">
      <CollapsibleTrigger asChild>
        <Button type="button" variant="ghost" className="w-full justify-between px-3 font-medium">
          <span>{t('databaseConnections.form.advanced')}</span>
          {advancedOpen ? (
            <ChevronDown className="size-4 text-muted-foreground" />
          ) : (
            <ChevronRight className="size-4 text-muted-foreground" />
          )}
        </Button>
      </CollapsibleTrigger>

      <CollapsibleContent className="space-y-3 border-t p-3">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-0.5">
            <Label htmlFor="db-tls">{t('databaseConnections.form.tls')}</Label>
          </div>
          <Controller
            control={control}
            name="tlsEnabled"
            render={({ field }) => (
              <Switch
                id="db-tls"
                checked={field.value}
                onCheckedChange={(checked) => {
                  field.onChange(checked)
                  if (checked) setValue('tlsVerifyCertificate', true, { shouldDirty: true })
                }}
              />
            )}
          />
        </div>

        <div className="flex items-center justify-between gap-3 border-t pt-3">
          <div className="space-y-0.5">
            <Label htmlFor="db-tls-verify" className={!tlsEnabled ? 'text-muted-foreground' : ''}>
              {t('databaseConnections.form.tlsVerify')}
            </Label>
            <p className="text-xs text-muted-foreground">
              {tlsEnabled && !tlsVerifyCertificate
                ? t('databaseConnections.form.tlsNoVerifyHint')
                : t('databaseConnections.form.tlsVerifyHint')}
            </p>
          </div>
          <Controller
            control={control}
            name="tlsVerifyCertificate"
            render={({ field }) => (
              <Switch
                id="db-tls-verify"
                disabled={!tlsEnabled}
                checked={field.value}
                onCheckedChange={field.onChange}
              />
            )}
          />
        </div>

        <div className="space-y-1 border-t pt-3">
          <Label htmlFor="db-timeout">{t('databaseConnections.form.connectTimeout')}</Label>
          <Input
            id="db-timeout"
            type="number"
            min={1}
            max={60}
            {...register('connectTimeoutSeconds', { valueAsNumber: true })}
            aria-invalid={Boolean(errors.connectTimeoutSeconds)}
          />
          <p className="text-xs text-muted-foreground">{t('databaseConnections.form.connectTimeoutHint')}</p>
          {errors.connectTimeoutSeconds && (
            <p className="text-xs text-destructive">{fieldError(errors.connectTimeoutSeconds)}</p>
          )}
        </div>
      </CollapsibleContent>
    </Collapsible>
  )
}
