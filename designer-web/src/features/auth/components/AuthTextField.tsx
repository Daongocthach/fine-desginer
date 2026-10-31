import { forwardRef, useState, type ComponentProps, type ComponentType } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Input } from '@/common/components/ui/input'
import { Label } from '@/common/components/ui/label'
import { Toggle } from '@/common/components/ui/toggle'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'

interface AuthTextFieldProps extends Omit<ComponentProps<'input'>, 'id' | 'className'> {
  id: string
  label: string
  icon: ComponentType<{ size?: number; strokeWidth?: number }>
  error?: string
  /** Adds a show/hide toggle for password fields. */
  revealable?: boolean
}

/** Text field of the sign-in and registration cards (styled by `login.css`). */
export const AuthTextField = forwardRef<HTMLInputElement, AuthTextFieldProps>(function AuthTextField(
  { id, label, icon: Icon, error, revealable = false, type = 'text', ...inputProps },
  ref,
) {
  const { t } = useTranslation()
  const [revealed, setRevealed] = useState(false)
  const errorId = error ? `${id}-error` : undefined
  const toggleLabel = revealed ? t('auth.hidePassword') : t('auth.showPassword')

  return (
    <div className="login-field-group">
      {/* Font size, weight and colour come from `.login-field-group label` in login.css. */}
      <Label htmlFor={id} className="leading-normal">
        {label}
      </Label>
      <div className="login-input-wrapper">
        <span className="input-icon-left" aria-hidden="true">
          <Icon size={18} strokeWidth={1.8} />
        </span>
        <Input
          ref={ref}
          id={id}
          // login.css sizes the field; drop the app field shadow and hover border it does not set.
          className={cn('login-input shadow-none hover:border-input', revealable && 'has-right-icon')}
          type={revealable && revealed ? 'text' : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={errorId}
          {...inputProps}
        />
        {revealable && (
          <SimpleTooltip content={toggleLabel}>
            <Toggle
              type="button"
              size="xs"
              className="input-icon-right-btn h-auto w-auto min-w-0"
              pressed={revealed}
              onPressedChange={setRevealed}
              aria-label={toggleLabel}
            >
              {revealed ? <Eye size={18} strokeWidth={1.8} /> : <EyeOff size={18} strokeWidth={1.8} />}
            </Toggle>
          </SimpleTooltip>
        )}
      </div>
      {error && (
        <p id={errorId} className="login-field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
})
