import { ShieldCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Checkbox } from '@/common/components/ui/checkbox'
import { Label } from '@/common/components/ui/label'
import { useRuntimeRoles } from '@/features/runtime/hooks/useRuntimeAdmin'
import { clearWidgetRoles, toggleWidgetRole, widgetAllowedRoleIds } from '@/features/runtime/utils/widget-access.utils'
import type { DesignerWidget, WidgetConfig } from '@/features/widgets/types'
import { getErrorMessage } from '@/services/api'

export interface WidgetAccessSectionProps {
  projectId?: string
  /** The widget, or the screen with `subject="screen"` (same `config.access` rule). */
  widget: Pick<DesignerWidget, 'id' | 'config'>
  onConfigChange: (patch: WidgetConfig) => void
  /** Hide the heading when a surrounding group already shows it. */
  showTitle?: boolean
  subject?: 'widget' | 'screen'
}

/**
 * Runtime roles that see the widget (or open the screen). Every role is ticked
 * by default; untick a role to hide the widget (and its children) or the
 * screen from it. The server removes hidden widgets and screens from the
 * runtime, so their tags can't be read or written. Applied when published.
 */
export function WidgetAccessSection({
  projectId,
  widget,
  onConfigChange,
  showTitle = true,
  subject = 'widget',
}: WidgetAccessSectionProps) {
  const { t } = useTranslation()
  const texts = subject === 'screen' ? 'runtime.screenAccess' : 'runtime.widgetAccess'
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
      aria-label={showTitle ? undefined : t(`${texts}.title`)}
    >
      <div
        className={
          showTitle ? 'flex items-center justify-between gap-2' : 'flex items-center justify-end gap-2 empty:hidden'
        }
      >
        {showTitle && (
          <h3
            id={`widget-access-${widget.id}`}
            className="flex items-center gap-1.5 text-2xs font-semibold uppercase tracking-wide text-muted-foreground"
          >
            <ShieldCheck size={13} aria-hidden="true" />
            {t(`${texts}.title`)}
          </h3>
        )}
        {allowed && roles.length > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className="h-6 px-2 text-2xs"
            onClick={() => onConfigChange(clearWidgetRoles(widget.config))}
          >
            {t(`${texts}.allRoles`)}
          </Button>
        )}
      </div>
      {rolesQuery.isError ? (
        <p role="alert" className="text-xs text-destructive">
          {getErrorMessage(rolesQuery.error, t(`${texts}.loadError`))}
        </p>
      ) : rolesQuery.isLoading ? (
        <p role="status" className="text-xs text-muted-foreground">
          {t(`${texts}.loading`)}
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
                  <Label
                    htmlFor={id}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-xs font-normal text-inherit"
                  >
                    <span className="truncate">{role.name}</span>
                    <span className="font-mono text-3xs text-muted-foreground">{role.code}</span>
                  </Label>
                </li>
              )
            })}
          </ul>
          <p className={visibleCount === 0 ? 'text-2xs text-destructive' : 'text-2xs text-muted-foreground'}>
            {!allowed
              ? t(`${texts}.everyone`)
              : visibleCount === 0
                ? t(`${texts}.nobody`)
                : t(`${texts}.restricted`, { count: visibleCount, total: roles.length })}
          </p>
          <p className="text-2xs leading-relaxed text-muted-foreground">{t(`${texts}.hint`)}</p>
        </>
      )}
    </section>
  )
}
