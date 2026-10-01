import { useMemo, useState } from 'react'
import { Check, Globe, Plus, Search } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/common/components/ui/dropdown-menu'
import { Input } from '@/common/components/ui/input'
import { cn } from '@/utils/cn'
import { WORLD_LANGUAGES } from '../../constants'
import { languageDisplayName } from '../../utils/project-localization.utils'
import { CustomLanguageForm } from './CustomLanguageForm'

interface AddLanguageMenuProps {
  /** Lower-case locales already used by the project. */
  existingLocales: ReadonlySet<string>
  disabled: boolean
  pending: boolean
  /** Resolves true when the language was added. */
  onAdd: (locale: string, displayName: string) => Promise<boolean>
}

/** Adds a project language from the world language list or from a custom locale. */
export function AddLanguageMenu({ existingLocales, disabled, pending, onAdd }: AddLanguageMenuProps) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [showCustomForm, setShowCustomForm] = useState(false)

  const languages = useMemo(
    () =>
      WORLD_LANGUAGES.map((language) => ({
        ...language,
        displayName: languageDisplayName(language.locale, i18n.language, language.nativeName),
      })),
    [i18n.language],
  )
  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase()
    if (!needle) return languages
    return languages.filter(
      (language) =>
        language.displayName.toLowerCase().includes(needle) ||
        language.nativeName.toLowerCase().includes(needle) ||
        language.locale.toLowerCase().includes(needle),
    )
  }, [languages, search])

  const add = async (locale: string, displayName: string) => {
    const added = await onAdd(locale, displayName)
    if (added) {
      setOpen(false)
      setShowCustomForm(false)
      setSearch('')
    }
    return added
  }

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          className="h-9 gap-1.5 border-slate-200 bg-white text-xs font-medium shadow-xs hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900"
        >
          <Plus size={14} aria-hidden="true" />
          <span>{t('localization.addLanguage')}</span>
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-72 p-2 shadow-xl">
        {showCustomForm ? (
          <CustomLanguageForm
            existingLocales={existingLocales}
            pending={pending}
            onSubmit={add}
            onBack={() => setShowCustomForm(false)}
          />
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-semibold text-foreground">{t('localization.worldLanguages')}</span>
              <span className="text-[10px] text-muted-foreground">
                {t('localization.languageCount', { count: filtered.length })}
              </span>
            </div>

            <Input
              aria-label={t('localization.worldLanguageSearch')}
              startIcon={<Search size={13} />}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('localization.worldLanguageSearchPlaceholder')}
              className="h-8 pl-8 text-xs"
              autoFocus
            />

            <div className="max-h-56 overflow-y-auto space-y-0.5 pr-0.5">
              {filtered.map((language) => {
                const alreadyAdded = existingLocales.has(language.locale.toLowerCase())
                return (
                  <Button
                    key={language.locale}
                    type="button"
                    variant="ghost"
                    size="xs"
                    disabled={alreadyAdded || pending}
                    onClick={() => void add(language.locale, language.displayName)}
                    className={cn(
                      'h-auto w-full justify-between rounded-md px-2.5 py-1.5 text-left text-xs font-normal',
                      alreadyAdded ? 'bg-muted/30 text-muted-foreground' : 'hover:bg-primary/10 hover:text-primary',
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <Globe size={13} className="text-muted-foreground shrink-0" aria-hidden="true" />
                      <span className="font-medium truncate">{language.displayName}</span>
                      <span className="text-[10px] text-muted-foreground truncate">({language.nativeName})</span>
                    </span>
                    <span className="shrink-0 text-right">
                      {alreadyAdded ? (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                          <Check size={11} aria-hidden="true" /> {t('localization.alreadyAdded')}
                        </span>
                      ) : (
                        <code className="rounded-sm bg-muted px-1 text-[9px] font-mono text-muted-foreground">
                          {language.locale}
                        </code>
                      )}
                    </span>
                  </Button>
                )
              })}
              {!filtered.length && (
                <p className="py-3 text-center text-xs text-muted-foreground">{t('localization.noLanguageFound')}</p>
              )}
            </div>

            <div className="border-t border-border pt-1.5">
              <Button
                type="button"
                variant="link"
                size="xs"
                onClick={() => setShowCustomForm(true)}
                className="h-6 w-full text-[11px] font-medium"
              >
                {t('localization.customLanguage')}
              </Button>
            </div>
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
