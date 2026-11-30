import { useState } from 'react'
import { Trash2, TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Card } from '@/common/components/ui/card'
import type { User } from '@/types/user.types'
import { DeleteAccountDialog } from './DeleteAccountDialog'

/** "Danger zone" card at the bottom of the account page: permanent account deletion. */
export function AccountDangerZoneCard({ user }: { user: User }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)

  return (
    <Card className="flex flex-col gap-4 border-destructive/30 p-6 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-1">
        <div className="flex items-center gap-1.5 text-destructive">
          <TriangleAlert size={18} aria-hidden="true" />
          <h2 className="text-sm font-semibold">{t('profile.deleteAccount.zoneTitle')}</h2>
        </div>
        <p className="max-w-md text-pj-body leading-relaxed text-muted-foreground">
          {t('profile.deleteAccount.zoneDescription')}
        </p>
      </div>
      <Button
        type="button"
        variant="destructive"
        className="self-start whitespace-nowrap sm:self-center"
        onClick={() => setOpen(true)}
      >
        <Trash2 size={16} aria-hidden="true" />
        {t('profile.deleteAccount.button')}
      </Button>
      <DeleteAccountDialog user={user} open={open} onOpenChange={setOpen} />
    </Card>
  )
}
