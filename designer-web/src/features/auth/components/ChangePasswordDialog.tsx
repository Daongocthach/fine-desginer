import { useTranslation } from 'react-i18next'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/common/components/ui/dialog'
import { toast } from '@/common/components/ui/sonner'
import { ChangePasswordForm } from './ChangePasswordForm'

/** Change-password dialog (Stitch): header, three password fields, footer actions. */
export function ChangePasswordDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[440px] gap-0 overflow-hidden p-0">
        <div className="border-b border-border p-5 pr-12">
          <DialogTitle className="text-base font-semibold">{t('profile.changePassword')}</DialogTitle>
          <DialogDescription className="mt-0.5">{t('profile.changePasswordSubtitle')}</DialogDescription>
        </div>
        {/* Mounted only while open, so each opening starts from empty fields. */}
        {open && (
          <ChangePasswordForm
            onCancel={() => onOpenChange(false)}
            onSuccess={() => {
              toast.success(t('profile.passwordSuccess'))
              onOpenChange(false)
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
