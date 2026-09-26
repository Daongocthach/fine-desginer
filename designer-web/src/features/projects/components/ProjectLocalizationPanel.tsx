import { useMemo, useState } from 'react'
import { Bot, Check, Languages, Plus, RefreshCw, Save, Search, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toast } from '@/components/ui/sonner'
import type { DesignerWidget } from '@/features/designer/designer.types'
import type {
  ProjectLanguageInput,
  TranslationStatus,
  WidgetTranslation,
} from '@/features/projects/project-localization.types'
import {
  useProjectLanguages,
  useProjectLocalizationMutations,
  useProjectLocalizationWidgets,
  useProjectTranslations,
} from '@/features/projects/use-project-localization'
import { extractTranslatableValues, normalizeLocale } from '@/utils/project-localization'

type TranslationFilter = 'all' | 'missing' | 'stale'

interface LanguageDraft extends ProjectLanguageInput {
  key: string
}

interface TranslationGroup {
  key: string
  widgetId: string
  property: string
  sourceValue: string
  screen: WidgetTranslation['screen']
  widget: WidgetTranslation['widget']
  rows: Map<string, WidgetTranslation>
}

export default function ProjectLocalizationPanel({ projectId, canEdit }: { projectId: string; canEdit: boolean }) {
  const languagesQuery = useProjectLanguages(projectId)
  const translationsQuery = useProjectTranslations(projectId)
  const projectWidgetsQuery = useProjectLocalizationWidgets(projectId)
  const { putLanguages, putTranslations, aiTranslate } = useProjectLocalizationMutations(projectId)
  const [languageDrafts, setLanguageDrafts] = useState<LanguageDraft[]>([])
  const [translationDrafts, setTranslationDrafts] = useState<Record<string, string>>({})
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<TranslationFilter>('all')
  const [languageDraftSource, setLanguageDraftSource] = useState(languagesQuery.data)

  if (languagesQuery.data !== languageDraftSource) {
    setLanguageDraftSource(languagesQuery.data)
    setLanguageDrafts(
      (languagesQuery.data ?? []).map((language) => ({
        key: language.id,
        locale: language.locale,
        displayName: language.displayName,
        isDefault: language.isDefault,
      })),
    )
  }

  const languages = useMemo(() => languagesQuery.data ?? [], [languagesQuery.data])
  const translations = useMemo(() => translationsQuery.data ?? [], [translationsQuery.data])
  const groups = useMemo(
    () => groupTranslations(translations, projectWidgetsQuery.data),
    [projectWidgetsQuery.data, translations],
  )
  const filteredGroups = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase()
    return groups.filter((group) => {
      const matchesSearch =
        !needle ||
        group.screen.name.toLocaleLowerCase().includes(needle) ||
        group.widget.name.toLocaleLowerCase().includes(needle) ||
        group.widget.type.toLocaleLowerCase().includes(needle) ||
        group.property.toLocaleLowerCase().includes(needle) ||
        group.sourceValue.toLocaleLowerCase().includes(needle)
      if (!matchesSearch) return false
      if (filter === 'missing')
        return languages.some((language) => !language.isDefault && !group.rows.has(language.locale))
      if (filter === 'stale') return [...group.rows.values()].some((row) => row.status === 'STALE')
      return true
    })
  }, [filter, groups, languages, search])

  const translationKey = (widgetId: string, property: string, locale: string) =>
    `${widgetId}\u0000${property}\u0000${locale}`
  const dirtyTranslationEntries = Object.entries(translationDrafts)

  const saveLanguages = async () => {
    const normalized = languageDrafts.map((language) => ({
      locale: normalizeLocale(language.locale),
      displayName: language.displayName.trim(),
      isDefault: language.isDefault,
    }))
    if (!normalized.length || normalized.some((language) => !language.locale || !language.displayName)) {
      toast.error('Mỗi ngôn ngữ cần locale và tên hiển thị.')
      return
    }
    if (new Set(normalized.map((language) => language.locale)).size !== normalized.length) {
      toast.error('Locale không được trùng nhau.')
      return
    }
    if (normalized.filter((language) => language.isDefault).length !== 1) {
      toast.error('Dự án phải có đúng một ngôn ngữ mặc định.')
      return
    }
    try {
      await putLanguages.mutateAsync(normalized)
      toast.success('Đã lưu cấu hình ngôn ngữ.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Không thể lưu cấu hình ngôn ngữ.')
    }
  }

  const saveTranslations = async () => {
    const payload = dirtyTranslationEntries.map(([key, value]) => {
      const [widgetId, property, locale] = key.split('\u0000')
      return { widgetId, property, locale, value }
    })
    try {
      await putTranslations.mutateAsync(payload)
      setTranslationDrafts({})
      toast.success(`Đã lưu ${payload.length} bản dịch.`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Không thể lưu bản dịch.')
    }
  }

  const translateWithAi = async () => {
    const targetLocales = languages.filter((language) => !language.isDefault).map((language) => language.locale)
    if (!targetLocales.length) {
      toast.info('Hãy thêm ít nhất một ngôn ngữ đích.')
      return
    }
    try {
      const result = await aiTranslate.mutateAsync({ targetLocales })
      toast.success(
        result.translated ? `AI đã dịch ${result.translated} nội dung.` : 'Không có nội dung cần dịch thêm.',
      )
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Không thể dịch bằng AI.')
    }
  }

  if (languagesQuery.isLoading || translationsQuery.isLoading || projectWidgetsQuery.isLoading) {
    return <div className="grid h-full place-items-center text-xs text-muted-foreground">Đang tải localization…</div>
  }

  const requestError = languagesQuery.error ?? translationsQuery.error ?? projectWidgetsQuery.error
  if (requestError) {
    return (
      <div className="space-y-3 p-4 text-xs text-destructive" role="alert">
        <p>{requestError instanceof Error ? requestError.message : 'Không thể tải localization.'}</p>
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            void Promise.all([languagesQuery.refetch(), translationsQuery.refetch(), projectWidgetsQuery.refetch()])
          }
        >
          <RefreshCw size={14} /> Thử lại
        </Button>
      </div>
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <div className="flex h-12 shrink-0 items-center justify-between border-b px-3">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <Languages size={15} className="text-primary" />
          Ngôn ngữ
        </div>
        <Button
          size="sm"
          className="h-8"
          disabled={!canEdit || aiTranslate.isPending}
          onClick={() => void translateWithAi()}
        >
          <Bot size={14} /> {aiTranslate.isPending ? 'Đang dịch…' : 'Dịch bằng AI'}
        </Button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3">
        <section className="space-y-3 rounded-md border bg-card p-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-xs font-semibold">Ngôn ngữ dự án</h3>
              <p className="mt-0.5 text-[10px] text-muted-foreground">
                Locale theo chuẩn BCP-47. Chỉ có một locale mặc định.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8"
              disabled={!canEdit || languageDrafts.length >= 50}
              onClick={() =>
                setLanguageDrafts((current) => [
                  ...current,
                  { key: crypto.randomUUID(), locale: '', displayName: '', isDefault: current.length === 0 },
                ])
              }
            >
              <Plus size={13} /> Thêm
            </Button>
          </div>
          <div className="space-y-2">
            {languageDrafts.map((language) => (
              <div key={language.key} className="grid grid-cols-[76px_minmax(0,1fr)_32px] gap-1.5">
                <Input
                  aria-label="Locale"
                  value={language.locale}
                  disabled={!canEdit}
                  placeholder="en-US"
                  className="h-9 font-mono text-[11px]"
                  onChange={(event) =>
                    setLanguageDrafts((current) =>
                      current.map((item) =>
                        item.key === language.key ? { ...item, locale: event.target.value } : item,
                      ),
                    )
                  }
                />
                <Input
                  aria-label="Tên ngôn ngữ"
                  value={language.displayName}
                  disabled={!canEdit}
                  placeholder="English"
                  className="h-9 text-[11px]"
                  onChange={(event) =>
                    setLanguageDrafts((current) =>
                      current.map((item) =>
                        item.key === language.key ? { ...item, displayName: event.target.value } : item,
                      ),
                    )
                  }
                />
                <Button
                  type="button"
                  size="icon"
                  variant={language.isDefault ? 'default' : 'outline'}
                  className="h-9 w-8"
                  disabled={!canEdit}
                  title={language.isDefault ? 'Ngôn ngữ mặc định' : 'Đặt làm mặc định'}
                  aria-label={language.isDefault ? 'Ngôn ngữ mặc định' : 'Đặt làm mặc định'}
                  onClick={() =>
                    setLanguageDrafts((current) =>
                      current.map((item) => ({ ...item, isDefault: item.key === language.key })),
                    )
                  }
                >
                  <Check size={13} />
                </Button>
                <div className="col-span-3 flex justify-end">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 text-[10px] text-destructive"
                    disabled={!canEdit || languageDrafts.length === 1}
                    onClick={() => {
                      const next = languageDrafts.filter((item) => item.key !== language.key)
                      if (language.isDefault && next[0]) next[0] = { ...next[0], isDefault: true }
                      setLanguageDrafts(next)
                    }}
                  >
                    <Trash2 size={12} /> Xóa locale
                  </Button>
                </div>
              </div>
            ))}
          </div>
          <Button
            className="h-9 w-full"
            disabled={!canEdit || putLanguages.isPending}
            onClick={() => void saveLanguages()}
          >
            <Save size={14} /> {putLanguages.isPending ? 'Đang lưu…' : 'Lưu danh sách ngôn ngữ'}
          </Button>
        </section>

        <section className="space-y-3 rounded-md border bg-card p-3">
          <div>
            <h3 className="text-xs font-semibold">Bảng bản dịch</h3>
            <p className="mt-0.5 text-[10px] text-muted-foreground">
              {groups.length} thuộc tính có thể dịch trên mọi màn hình.
            </p>
          </div>
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 text-muted-foreground" size={14} />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Tìm screen, widget, property…"
              className="h-9 pl-8 text-xs"
            />
          </div>
          <Select value={filter} onValueChange={(value) => setFilter(value as TranslationFilter)}>
            <SelectTrigger className="h-9 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả trạng thái</SelectItem>
              <SelectItem value="missing">Đang thiếu bản dịch</SelectItem>
              <SelectItem value="stale">Bản dịch đã cũ</SelectItem>
            </SelectContent>
          </Select>

          <div className="overflow-x-auto rounded-md border">
            <table className="min-w-max text-left text-[10px]">
              <thead className="sticky top-0 bg-muted">
                <tr>
                  <th className="w-44 px-2 py-2 font-semibold">Screen / Widget / Property</th>
                  {languages.map((language) => (
                    <th key={language.locale} className="min-w-44 px-2 py-2 font-semibold">
                      {language.displayName}
                      <span className="ml-1 font-mono text-muted-foreground">{language.locale}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredGroups.map((group) => (
                  <tr key={group.key} className="border-t align-top">
                    <td className="max-w-44 px-2 py-2">
                      <p className="truncate font-medium" title={group.screen.name}>
                        {group.screen.name}
                      </p>
                      <p className="truncate text-muted-foreground" title={group.widget.name}>
                        {group.widget.name} · {group.widget.type}
                      </p>
                      <code className="block truncate text-[9px] text-primary" title={group.property}>
                        {group.property}
                      </code>
                    </td>
                    {languages.map((language) => {
                      const row = group.rows.get(language.locale)
                      const key = translationKey(group.widgetId, group.property, language.locale)
                      const value =
                        translationDrafts[key] ?? row?.value ?? (language.isDefault ? group.sourceValue : '')
                      return (
                        <td key={language.locale} className="px-2 py-2">
                          <Input
                            aria-label={`${group.widget.name} ${group.property} ${language.displayName}`}
                            value={value}
                            readOnly={language.isDefault || !canEdit}
                            placeholder={language.isDefault ? undefined : 'Thiếu bản dịch'}
                            className="h-9 min-w-40 text-[11px]"
                            onChange={(event) =>
                              setTranslationDrafts((current) => ({ ...current, [key]: event.target.value }))
                            }
                          />
                          <div className="mt-1 flex items-center justify-between gap-1">
                            <StatusBadge status={language.isDefault ? 'SOURCE' : row?.status} />
                            {Object.hasOwn(translationDrafts, key) && <span className="text-amber-600">Chưa lưu</span>}
                          </div>
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            {!filteredGroups.length && (
              <p className="p-4 text-center text-xs text-muted-foreground">Không có nội dung phù hợp bộ lọc.</p>
            )}
          </div>
          <Button
            className="h-9 w-full"
            disabled={!canEdit || !dirtyTranslationEntries.length || putTranslations.isPending}
            onClick={() => void saveTranslations()}
          >
            <Save size={14} />{' '}
            {putTranslations.isPending ? 'Đang lưu…' : `Lưu bản dịch (${dirtyTranslationEntries.length})`}
          </Button>
        </section>
      </div>
    </div>
  )
}

function groupTranslations(
  translations: WidgetTranslation[],
  sources: Array<{ screen: { id: string; name: string }; widget: DesignerWidget }>,
): TranslationGroup[] {
  const groups = new Map<string, TranslationGroup>()
  for (const source of sources) {
    for (const translatable of extractTranslatableValues(source.widget.config)) {
      const key = `${source.widget.id}\u0000${translatable.property}`
      groups.set(key, {
        key,
        widgetId: source.widget.id,
        property: translatable.property,
        sourceValue: translatable.value,
        screen: source.screen,
        widget: { id: source.widget.id, name: source.widget.name, type: source.widget.type },
        rows: new Map<string, WidgetTranslation>(),
      })
    }
  }
  for (const row of translations) {
    const key = `${row.widgetId}\u0000${row.property}`
    const group = groups.get(key) ?? {
      key,
      widgetId: row.widgetId,
      property: row.property,
      sourceValue: row.sourceValue,
      screen: row.screen,
      widget: row.widget,
      rows: new Map<string, WidgetTranslation>(),
    }
    group.rows.set(row.locale, row)
    const source = row.language.isDefault ? row.value : row.sourceValue
    group.sourceValue = source
    groups.set(key, group)
  }
  return [...groups.values()].sort((left, right) =>
    `${left.screen.name}\u0000${left.widget.name}\u0000${left.property}`.localeCompare(
      `${right.screen.name}\u0000${right.widget.name}\u0000${right.property}`,
    ),
  )
}

function StatusBadge({ status }: { status?: TranslationStatus }) {
  if (!status)
    return (
      <Badge variant="outline" className="h-5 rounded-md px-1.5 text-[9px]">
        THIẾU
      </Badge>
    )
  const label = status === 'SOURCE' ? 'GỐC' : status
  return (
    <Badge
      variant={status === 'STALE' ? 'destructive' : status === 'SOURCE' ? 'active' : 'secondary'}
      className="h-5 rounded-md px-1.5 text-[9px]"
    >
      {label}
    </Badge>
  )
}
