import { Eye, EyeOff } from 'lucide-react'
import { forwardRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Input, type InputProps } from '@/common/components/ui/input'
import { Toggle } from '@/common/components/ui/toggle'

export const DatabasePasswordField = forwardRef<HTMLInputElement, InputProps>((props, ref) => {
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
      <Toggle
        type="button"
        size="xs"
        pressed={revealed}
        onPressedChange={setRevealed}
        className="absolute right-1 w-7 px-0 text-muted-foreground hover:text-foreground data-[state=on]:bg-transparent data-[state=on]:text-muted-foreground data-[state=on]:hover:text-foreground"
        aria-label={revealed ? t('databaseConnections.form.hidePassword') : t('databaseConnections.form.showPassword')}
      >
        {revealed ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
      </Toggle>
    </div>
  )
})

DatabasePasswordField.displayName = 'DatabasePasswordField'
