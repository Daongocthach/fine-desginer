import { Eye, EyeOff } from 'lucide-react'
import { forwardRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Input, type InputProps } from '@/common/components/ui/input'

export const DatabasePasswordField = forwardRef<HTMLInputElement, InputProps>(
  (props, ref) => {
    const { t } = useTranslation()
    const [revealed, setRevealed] = useState(false)

    return (
      <div className="relative flex items-center">
        <Input
          {...props}
          ref={ref}
          type={revealed ? 'text' : 'password'}
          autoComplete="new-password"
          spellCheck={false}
          className="pr-10"
        />
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={() => setRevealed((v) => !v)}
          className="absolute right-1 text-muted-foreground hover:text-foreground"
          aria-label={
            revealed
              ? t('databaseConnections.form.hidePassword')
              : t('databaseConnections.form.showPassword')
          }
          aria-pressed={revealed}
        >
          {revealed ? (
            <EyeOff className="size-3.5" />
          ) : (
            <Eye className="size-3.5" />
          )}
        </Button>
      </div>
    )
  },
)

DatabasePasswordField.displayName = 'DatabasePasswordField'
