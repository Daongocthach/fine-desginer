export interface WorldLanguageOption {
  locale: string
  /** Name of the language in the language itself. */
  nativeName: string
}

/** Languages offered when adding a project language; names in the UI language come from `Intl.DisplayNames`. */
export const WORLD_LANGUAGES: readonly WorldLanguageOption[] = [
  { locale: 'en', nativeName: 'English' },
  { locale: 'vi', nativeName: 'Tiếng Việt' },
  { locale: 'zh-CN', nativeName: '简体中文' },
  { locale: 'zh-TW', nativeName: '繁體中文' },
  { locale: 'ja', nativeName: '日本語' },
  { locale: 'ko', nativeName: '한국어' },
  { locale: 'fr', nativeName: 'Français' },
  { locale: 'de', nativeName: 'Deutsch' },
  { locale: 'es', nativeName: 'Español' },
  { locale: 'pt', nativeName: 'Português' },
  { locale: 'it', nativeName: 'Italiano' },
  { locale: 'ru', nativeName: 'Русский' },
  { locale: 'th', nativeName: 'ไทย' },
  { locale: 'id', nativeName: 'Bahasa Indonesia' },
  { locale: 'ms', nativeName: 'Bahasa Melayu' },
  { locale: 'hi', nativeName: 'हिन्दी' },
  { locale: 'ar', nativeName: 'العربية' },
  { locale: 'tr', nativeName: 'Türkçe' },
  { locale: 'nl', nativeName: 'Nederlands' },
  { locale: 'pl', nativeName: 'Polski' },
  { locale: 'sv', nativeName: 'Svenska' },
  { locale: 'da', nativeName: 'Dansk' },
  { locale: 'no', nativeName: 'Norsk' },
  { locale: 'fi', nativeName: 'Suomi' },
  { locale: 'cs', nativeName: 'Čeština' },
  { locale: 'hu', nativeName: 'Magyar' },
  { locale: 'el', nativeName: 'Ελληνικά' },
  { locale: 'ro', nativeName: 'Română' },
  { locale: 'uk', nativeName: 'Українська' },
  { locale: 'he', nativeName: 'עברית' },
  { locale: 'fil', nativeName: 'Filipino' },
  { locale: 'bn', nativeName: 'বাংলা' },
  { locale: 'my', nativeName: 'မြန်မာဘာသာ' },
  { locale: 'km', nativeName: 'ភាសាខ្មែរ' },
  { locale: 'lo', nativeName: 'ພາສາລາວ' },
]
