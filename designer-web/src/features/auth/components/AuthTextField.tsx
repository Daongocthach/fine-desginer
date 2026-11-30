import { forwardRef, useState, type ComponentProps } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { Label } from '@/common/components/ui/label'
import { cn } from '@/utils/cn'

interface AuthTextFieldProps extends Omit<ComponentProps<'input'>, 'id' | 'className'> {
  id: string
  label: string
  error?: string
  /** Adds a show/hide toggle for password fields. */
  revealable?: boolean
}

/** Text field of the sign-in and registration cards. */
export const AuthTextField = forwardRef<HTMLInputElement, AuthTextFieldProps>(function AuthTextField(
  { id, label, error, revealable = false, type = 'text', disabled, ...inputProps },
  ref,
) {
  const { t } = useTranslation()
  const [revealed, setRevealed] = useState(false)
  const errorId = error ? `${id}-error` : undefined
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
          className={cn('h-10 text-pj-body disabled:bg-muted disabled:opacity-100', revealable && 'pr-10')}
          type={revealable && revealed ? 'text' : type}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={errorId}
          {...inputProps}
        />
        {revealable && (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            disabled={disabled}
            aria-label={toggleLabel}
            aria-pressed={revealed}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            onClick={() => setRevealed((value) => !value)}
          >
            {revealed ? <EyeOff size={16} /> : <Eye size={16} />}
          </Button>
        )}
      </div>
      {error && (
        <p id={errorId} className="text-xs text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  )
})
