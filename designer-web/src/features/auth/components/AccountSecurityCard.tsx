import { useState } from 'react'
import { KeyRound, LogOut } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { SettingsCard, SettingsItem } from '@/features/settings/components/SettingsCard'
import { ChangePasswordDialog } from './ChangePasswordDialog'
import { LogoutConfirmDialog } from './LogoutConfirmDialog'

/** Security card of the account page: change password (dialog) and sign out. */
export function AccountSecurityCard() {
  const { t } = useTranslation()
  const [passwordOpen, setPasswordOpen] = useState(false)
  const [logoutOpen, setLogoutOpen] = useState(false)

  return (
    <>
      <SettingsCard title={t('profile.security')} description={t('profile.securitySubtitle')}>
        <SettingsItem title={t('profile.password')} description={t('profile.passwordDescription')}>
          <Button type="button" variant="outline" onClick={() => setPasswordOpen(true)}>
            <KeyRound size={16} className="text-muted-foreground" aria-hidden="true" />
            {t('profile.changePassword')}
          </Button>
        </SettingsItem>
        <SettingsItem title={t('settings.logout.title')} description={t('settings.logout.description')}>
          <Button type="button" variant="outline" onClick={() => setLogoutOpen(true)}>
            <LogOut size={16} className="text-muted-foreground" />
            {t('settings.logout.title')}
          </Button>
        </SettingsItem>
      </SettingsCard>
      <ChangePasswordDialog open={passwordOpen} onOpenChange={setPasswordOpen} />
      <LogoutConfirmDialog open={logoutOpen} onOpenChange={setLogoutOpen} />
    </>
  )
}
