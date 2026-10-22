import { Fragment, useState, type ComponentType, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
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
  const headClassName =
    'py-3.5 px-4 font-semibold text-slate-600 dark:text-slate-400 whitespace-nowrap bg-slate-50 dark:bg-[#09101d]'

  return (
    <div className="bg-card border border-border rounded-xl shadow-xs overflow-hidden">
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
                        <div
                          className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[220px] mt-0.5"
                          title={row.description}
                        >
                          {row.description}
                        </div>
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
                    <span
                      className="text-xs text-slate-600 dark:text-slate-400 truncate block max-w-[200px]"
                      title={row.endpointTitle ?? row.endpoint}
                    >
                      {row.endpoint}
                    </span>
                  </TableCell>
                  <TableCell className="py-3 px-4 text-right whitespace-nowrap text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                    {row.latency}
                  </TableCell>
                  <TableCell className="py-3 px-4">
                    <dl className="flex flex-col gap-0.5 text-xs">
                      {row.details.map((detail) => (
                        <div key={detail.label} className="flex gap-1.5 min-w-0">
                          <dt className="text-slate-500 dark:text-slate-400 shrink-0">{detail.label}:</dt>
                          <dd
                            className="font-medium text-slate-700 dark:text-slate-300 truncate max-w-[180px]"
                            title={detail.title}
                          >
                            {detail.value}
                          </dd>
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
                        className="bg-white hover:bg-slate-50 dark:bg-card dark:hover:bg-accent"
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
                      <div className="flex items-center justify-between mb-1.5 text-[11px] text-muted-foreground">
                        <span className="font-semibold uppercase tracking-wider">
                          {t('systemHealth.columns.response')}
                        </span>
                        <span className="font-mono">{row.response.statusLabel}</span>
                      </div>
                      <pre
                        className={cn(
                          'p-3 rounded-md text-xs font-mono overflow-x-auto border bg-white dark:bg-card',
                          row.response.ok
                            ? 'border-border text-emerald-700 dark:text-emerald-400'
                            : 'border-rose-500/20 text-rose-700 dark:text-rose-400',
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
