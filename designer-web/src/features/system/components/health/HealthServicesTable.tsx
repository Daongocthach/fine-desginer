import { Fragment, useState, type ComponentType, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'

export interface HealthServiceDetail {
  label: string
  value: ReactNode
  title?: string
}

export interface HealthServiceRow {
  key: string
  icon: ComponentType<{ size?: number }>
  iconClassName: string
  name: string
  description: string
  status: { variant: 'active' | 'destructive' | 'offline'; dotClassName: string; label: string }
  endpoint: string
  endpointTitle?: string
  latency: string
  details: HealthServiceDetail[]
  /** Raw response of the health endpoint, for troubleshooting. */
  response?: { statusLabel: string; ok: boolean; payload: unknown }
}

/** Every subsystem on the system health page, one row each. */
export function HealthServicesTable({ rows }: { rows: HealthServiceRow[] }) {
  const { t } = useTranslation()
  const [expanded, setExpanded] = useState<string | null>(null)
  const headClassName = 'py-3.5 px-4 font-semibold text-foreground/80 whitespace-nowrap bg-muted/50'

  return (
    <div className="bg-card border border-border rounded-lg overflow-hidden">
      <Table className="min-w-[760px]">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className={headClassName}>{t('systemHealth.columns.service')}</TableHead>
            <TableHead className={headClassName}>{t('systemHealth.columns.status')}</TableHead>
            <TableHead className={headClassName}>{t('systemHealth.columns.endpoint')}</TableHead>
            <TableHead className={cn(headClassName, 'text-right')}>{t('systemHealth.columns.latency')}</TableHead>
            <TableHead className={headClassName}>{t('systemHealth.columns.details')}</TableHead>
            <TableHead className={cn(headClassName, 'w-[1%]')}>
              <span className="sr-only">{t('systemHealth.columns.response')}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const Icon = row.icon
            const open = expanded === row.key
            return (
              <Fragment key={row.key}>
                <TableRow className={cn(open && 'bg-muted/30')}>
                  <TableCell className="py-3 px-4">
                    <div className="flex items-center gap-3 min-w-[180px]">
                      <div className={cn('p-2 rounded-md shrink-0', row.iconClassName)}>
                        <Icon size={16} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-foreground">{row.name}</div>
                        <SimpleTooltip content={row.description}>
                          <div className="text-xs text-muted-foreground truncate max-w-[220px] mt-0.5">
                            {row.description}
                          </div>
                        </SimpleTooltip>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="py-3 px-4 whitespace-nowrap">
                    <Badge variant={row.status.variant}>
                      <span aria-hidden="true" className={cn('w-1.5 h-1.5 rounded-full', row.status.dotClassName)} />
                      <span>{row.status.label}</span>
                    </Badge>
                  </TableCell>
                  <TableCell className="py-3 px-4">
                    <SimpleTooltip content={row.endpointTitle ?? row.endpoint}>
                      <span className="text-xs text-foreground/80 truncate block max-w-[200px]">{row.endpoint}</span>
                    </SimpleTooltip>
                  </TableCell>
                  <TableCell className="py-3 px-4 text-right whitespace-nowrap text-xs font-semibold tabular-nums text-foreground/80">
                    {row.latency}
                  </TableCell>
                  <TableCell className="py-3 px-4">
                    <dl className="flex flex-col gap-0.5 text-xs">
                      {row.details.map((detail) => (
                        <div key={detail.label} className="flex gap-1.5 min-w-0">
                          <dt className="text-muted-foreground shrink-0">{detail.label}:</dt>
                          <SimpleTooltip content={detail.title}>
                            <dd className="font-medium text-foreground/80 truncate max-w-[180px]">{detail.value}</dd>
                          </SimpleTooltip>
                        </div>
                      ))}
                    </dl>
                  </TableCell>
                  <TableCell className="py-3 px-4 text-right">
                    {row.response && (
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        className="bg-card hover:bg-muted/50"
                        aria-expanded={open}
                        onClick={() => setExpanded(open ? null : row.key)}
                      >
                        <span>JSON</span>
                        <ChevronDown size={12} className={cn('transition-transform', open && 'rotate-180')} />
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
                {open && row.response && (
                  <TableRow className="hover:bg-transparent bg-muted/30">
                    <TableCell colSpan={6} className="px-4 pt-0 pb-4">
                      <div className="flex items-center justify-between mb-1.5 text-2xs text-muted-foreground">
                        <span className="font-semibold uppercase tracking-wider">
                          {t('systemHealth.columns.response')}
                        </span>
                        <span className="font-mono">{row.response.statusLabel}</span>
                      </div>
                      <pre
                        className={cn(
                          'p-3 rounded-md text-xs font-mono overflow-x-auto border bg-card',
                          row.response.ok ? 'border-border text-success' : 'border-destructive/20 text-destructive',
                        )}
                      >
                        {JSON.stringify(row.response.payload, null, 2)}
                      </pre>
                    </TableCell>
                  </TableRow>
                )}
              </Fragment>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}
