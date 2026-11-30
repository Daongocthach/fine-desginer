import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'

/** Title, subtitle and the "Add role" button of the roles page (same look as projects / users). */
export function RolesPageHeader({ onCreate }: { onCreate: () => void }) {
  const { t } = useTranslation()
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-pj-title font-semibold tracking-tight text-pj-fg">{t('roles.title')}</h1>
        <p className="mt-0.5 text-xs text-pj-muted">{t('roles.pageSubtitle')}</p>
      </div>
      <Button
        type="button"
        onClick={onCreate}
        className="h-9 gap-1.5 rounded-lg bg-pj-accent px-3.5 text-pj-body font-medium text-primary-foreground shadow-sm hover:bg-pj-accent-hover active:scale-[0.98]"
      >
        <Plus size={18} aria-hidden="true" />
        {t('roles.addRole')}
      </Button>
    </div>
  )
}
