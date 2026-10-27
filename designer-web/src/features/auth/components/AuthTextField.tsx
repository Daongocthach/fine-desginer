import { forwardRef, useState, type ComponentProps, type ComponentType } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'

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
      <label htmlFor={id}>{label}</label>
      <div className="login-input-wrapper">
        <span className="input-icon-left" aria-hidden="true">
          <Icon size={18} strokeWidth={1.8} />
        </span>
        <input
          ref={ref}
          id={id}
          className={revealable ? 'login-input has-right-icon' : 'login-input'}
          type={revealable && revealed ? 'text' : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={errorId}
          {...inputProps}
        />
        {revealable && (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="input-icon-right-btn h-auto w-auto"
            onClick={() => setRevealed((current) => !current)}
            title={toggleLabel}
            aria-label={toggleLabel}
            aria-pressed={revealed}
          >
            {revealed ? <Eye size={18} strokeWidth={1.8} /> : <EyeOff size={18} strokeWidth={1.8} />}
          </Button>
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
