import { ShieldCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Checkbox } from '@/common/components/ui/checkbox'
import { useRuntimeRoles } from '@/features/runtime/hooks/useRuntimeAdmin'
import { clearWidgetRoles, toggleWidgetRole, widgetAllowedRoleIds } from '@/features/runtime/utils/widget-access.utils'
import type { DesignerWidget, WidgetConfig } from '@/features/widgets/types'
import { getErrorMessage } from '@/services/api'

export interface WidgetAccessSectionProps {
  projectId?: string
  widget: DesignerWidget
  onConfigChange: (patch: WidgetConfig) => void
  /** Hide the heading when a surrounding group already shows it. */
  showTitle?: boolean
}

/**
 * Runtime roles that see the widget. Every role is ticked by default; untick a
 * role to hide the widget (and its children) from it. The server removes
 * hidden widgets from the runtime, so their tags can't be read or written.
 */
export function WidgetAccessSection({ projectId, widget, onConfigChange, showTitle = true }: WidgetAccessSectionProps) {
  const { t } = useTranslation()
  const rolesQuery = useRuntimeRoles(projectId)
  const roles = rolesQuery.data ?? []
  const roleIds = roles.map((role) => role.id)
  const allowed = widgetAllowedRoleIds(widget.config)
  const visibleCount = allowed ? roles.filter((role) => allowed.includes(role.id)).length : roles.length

  if (!projectId) return null
  return (
    <section
      className="space-y-2.5"
      aria-labelledby={showTitle ? `widget-access-${widget.id}` : undefined}
      aria-label={showTitle ? undefined : t('runtime.widgetAccess.title')}
    >
      <div
        className={
          showTitle ? 'flex items-center justify-between gap-2' : 'flex items-center justify-end gap-2 empty:hidden'
        }
      >
        {showTitle && (
          <h3
            id={`widget-access-${widget.id}`}
            className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground"
          >
            <ShieldCheck size={13} aria-hidden="true" />
            {t('runtime.widgetAccess.title')}
          </h3>
        )}
        {allowed && roles.length > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className="h-6 px-2 text-[11px]"
            onClick={() => onConfigChange(clearWidgetRoles(widget.config))}
          >
            {t('runtime.widgetAccess.allRoles')}
          </Button>
        )}
      </div>
      {rolesQuery.isError ? (
        <p role="alert" className="text-xs text-destructive">
          {getErrorMessage(rolesQuery.error, t('runtime.widgetAccess.loadError'))}
        </p>
      ) : rolesQuery.isLoading ? (
        <p role="status" className="text-xs text-muted-foreground">
          {t('runtime.widgetAccess.loading')}
        </p>
      ) : (
        <>
          <ul className="space-y-1.5">
            {roles.map((role) => {
              const checked = !allowed || allowed.includes(role.id)
              const id = `widget-access-${widget.id}-${role.id}`
              return (
                <li key={role.id} className="flex items-center gap-2">
                  <Checkbox
                    id={id}
                    checked={checked}
                    onCheckedChange={(value) =>
                      onConfigChange(toggleWidgetRole(widget.config, roleIds, role.id, value === true))
                    }
                  />
                  <label htmlFor={id} className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-xs">
                    <span className="truncate">{role.name}</span>
                    <span className="font-mono text-[10px] text-muted-foreground">{role.code}</span>
                  </label>
                </li>
              )
            })}
          </ul>
          <p className={visibleCount === 0 ? 'text-[11px] text-destructive' : 'text-[11px] text-muted-foreground'}>
            {!allowed
              ? t('runtime.widgetAccess.everyone')
              : visibleCount === 0
                ? t('runtime.widgetAccess.nobody')
                : t('runtime.widgetAccess.restricted', { count: visibleCount, total: roles.length })}
          </p>
          <p className="text-[11px] leading-relaxed text-muted-foreground">{t('runtime.widgetAccess.hint')}</p>
        </>
      )}
    </section>
  )
}
