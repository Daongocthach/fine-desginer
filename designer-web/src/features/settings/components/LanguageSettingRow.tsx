import { useRef, useState } from 'react'
import { Globe } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { SUPPORTED_LANGUAGES } from '@/i18n/config'
import { SETTINGS_INTERACTIVE_ROW_CLASS } from '../constants/settings.constants'
import { SettingsRowChevron, SettingsRowContent } from './SettingsRow'

export function LanguageSettingRow() {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  const pointerTypeRef = useRef('')
  const currentLanguage =
    SUPPORTED_LANGUAGES.find((lang) => i18n.language?.startsWith(lang.code)) ?? SUPPORTED_LANGUAGES[0]

  return (
    <li>
      <DropdownMenu open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger
          asChild
          onPointerDown={(event) => {
            // Radix opens on pointerdown, so scrolling the page on a touch screen
            // would open the menu by accident. Touch and pen open it on click only.
            pointerTypeRef.current = event.pointerType
            if (event.pointerType !== 'mouse') event.preventDefault()
          }}
          onClick={() => {
            if (pointerTypeRef.current && pointerTypeRef.current !== 'mouse') setOpen(true)
            pointerTypeRef.current = ''
          }}
        >
          <Button type="button" variant="ghost" className={SETTINGS_INTERACTIVE_ROW_CLASS}>
            <SettingsRowContent
              icon={Globe}
              title={t('settings.language.title')}
              description={currentLanguage.label}
              trailing={<SettingsRowChevron />}
            />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuLabel>{t('common.selectLanguage')}</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={currentLanguage.code} onValueChange={(code) => void i18n.changeLanguage(code)}>
            {SUPPORTED_LANGUAGES.map((lang) => (
              <DropdownMenuRadioItem key={lang.code} value={lang.code} className="py-2 text-sm">
                <span lang={lang.code}>{lang.label}</span>
                <DropdownMenuShortcut className="uppercase">{lang.code}</DropdownMenuShortcut>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  )
}
