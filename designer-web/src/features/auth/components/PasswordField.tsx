import { forwardRef, useId, useState, type ComponentProps } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { Label } from '@/common/components/ui/label'

interface PasswordFieldProps extends Omit<ComponentProps<'input'>, 'type' | 'id'> {
  label: string
  error?: string
}

/** Password input with a show/hide toggle (account dialogs). */
export const PasswordField = forwardRef<HTMLInputElement, PasswordFieldProps>(function PasswordField(
  { label, error, ...inputProps },
  ref,
) {
  const { t } = useTranslation()
  const id = useId()
  const errorId = `${id}-error`
  const [revealed, setRevealed] = useState(false)
  const toggleLabel = revealed ? t('auth.hidePassword') : t('auth.showPassword')

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-pj-body font-medium text-foreground/85">
        {label}
      </Label>
      <div className="relative">
        <Input
          ref={ref}
          id={id}
          type={revealed ? 'text' : 'password'}
          className="pr-10"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          {...inputProps}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={toggleLabel}
          aria-pressed={revealed}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 text-placeholder hover:text-foreground"
          onClick={() => setRevealed((value) => !value)}
        >
          {revealed ? <EyeOff size={16} /> : <Eye size={16} />}
        </Button>
      </div>
      {error && (
        <p id={errorId} className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  )
})
