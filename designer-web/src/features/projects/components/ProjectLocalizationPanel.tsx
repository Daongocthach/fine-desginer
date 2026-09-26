import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import { ArrowUpDown, Check, Globe, Languages, Loader2, Plus, Search, Sparkles, Star, Trash2, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { toast } from '@/components/ui/sonner'
import type {
  ProjectLanguage,
  TranslationField,
  WidgetTranslation,
} from '@/features/projects/project-localization.types'
import {
  useInfiniteProjectTranslations,
  useProjectLanguages,
  useProjectLocalizationMutations,
} from '@/features/projects/use-project-localization'
import { WORLD_LANGUAGES, type WorldLanguageOption } from '@/features/projects/world-languages.constants'
import { normalizeLocale } from '@/utils/project-localization'

type TranslationSort = 'position' | 'field' | 'key' | 'missing'

interface TranslationGroup {
  key: string
  widgetId: string
  property: string
  sourceValue: string
  screen: WidgetTranslation['screen']
  widget: WidgetTranslation['widget']
  rows: Map<string, WidgetTranslation>
}

export default function ProjectLocalizationPanel({
  projectId,
  canEdit,
  onClose,
  closeGuardRef,
}: {
  projectId: string
  canEdit: boolean
  onClose?: () => void
  closeGuardRef?: MutableRefObject<boolean>
}) {
  const languagesQuery = useProjectLanguages(projectId)
  const translationsQuery = useInfiniteProjectTranslations(projectId, 50)
  const { fetchNextPage, hasNextPage, isFetchingNextPage } = translationsQuery
  const { putLanguages, putTranslations, aiTranslate } = useProjectLocalizationMutations(projectId)

  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<TranslationSort>('position')
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [savingKeys, setSavingKeys] = useState<Set<string>>(() => new Set())
  const [visibleCount, setVisibleCount] = useState(40)

  // Dropdown thêm ngôn ngữ thế giới
  const [addMenuOpen, setAddMenuOpen] = useState(false)
  const [langSearch, setLangSearch] = useState('')
  const [customLocale, setCustomLocale] = useState('')
  const [customName, setCustomName] = useState('')
  const [showCustomForm, setShowCustomForm] = useState(false)

  const saveQueuesRef = useRef(new Map<string, Promise<void>>())
  const loadMoreRef = useRef<HTMLTableRowElement>(null)
  const hasPendingChanges = Object.keys(drafts).length > 0 || savingKeys.size > 0

  useEffect(() => {
    if (closeGuardRef) closeGuardRef.current = !hasPendingChanges
  }, [closeGuardRef, hasPendingChanges])

  const languages = useMemo(() => languagesQuery.data ?? [], [languagesQuery.data])
  const existingLocales = useMemo(() => new Set(languages.map((l) => l.locale.toLowerCase())), [languages])

  const groups = useMemo(
    () => (translationsQuery.data?.pages.flatMap((page) => page.items) ?? []).map(toTranslationGroup),
    [translationsQuery.data],
  )

  const visibleGroups = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase()
    const result = groups.filter((group) => {
      if (!needle) return true
      return (
        group.screen.name.toLocaleLowerCase().includes(needle) ||
        group.widget.name.toLocaleLowerCase().includes(needle) ||
        group.widget.type.toLocaleLowerCase().includes(needle) ||
        group.property.toLocaleLowerCase().includes(needle) ||
        group.sourceValue.toLocaleLowerCase().includes(needle) ||
        [...group.rows.values()].some((row) => row.value.toLocaleLowerCase().includes(needle))
      )
    })
    return result.sort((left, right) => compareGroups(left, right, sort, languages))
  }, [groups, languages, search, sort])

  const renderedGroups = visibleGroups.slice(0, visibleCount)
  const hasMoreRows = visibleCount < visibleGroups.length
  const canAutoLoadPage = !search.trim() && Boolean(hasNextPage)

  useEffect(() => {
    const marker = loadMoreRef.current
    if (!marker || (!hasMoreRows && !canAutoLoadPage)) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        if (hasMoreRows) setVisibleCount((current) => Math.min(current + 40, visibleGroups.length))
        if (canAutoLoadPage && !isFetchingNextPage) void fetchNextPage()
      },
      { rootMargin: '240px' },
    )
    observer.observe(marker)
    return () => observer.disconnect()
  }, [canAutoLoadPage, fetchNextPage, hasMoreRows, isFetchingNextPage, visibleGroups.length])

  // Lọc danh sách ngôn ngữ thế giới theo từ khoá tìm kiếm
  const filteredWorldLanguages = useMemo(() => {
    const needle = langSearch.trim().toLowerCase()
    if (!needle) return WORLD_LANGUAGES
    return WORLD_LANGUAGES.filter(
      (item) =>
        item.displayName.toLowerCase().includes(needle) ||
        item.nativeName.toLowerCase().includes(needle) ||
        item.locale.toLowerCase().includes(needle),
    )
  }, [langSearch])

  const cellKey = (widgetId: string, property: string, locale: string) => `${widgetId}\u0000${property}\u0000${locale}`

  const saveCell = async (group: TranslationGroup, language: ProjectLanguage, value: string) => {
    if (language.isDefault || !canEdit) return
    const key = cellKey(group.widgetId, group.property, language.locale)
    const persisted = group.rows.get(language.locale)?.value ?? ''
    if (value === persisted) {
      setDrafts((current) => omitKey(current, key))
      return
    }

    setSavingKeys((current) => new Set(current).add(key))
    const previous = saveQueuesRef.current.get(key) ?? Promise.resolve()
    const task = previous
      .catch(() => undefined)
      .then(async () => {
        await putTranslations.mutateAsync([
          { widgetId: group.widgetId, property: group.property, locale: language.locale, value },
        ])
        setDrafts((current) => (current[key] === value ? omitKey(current, key) : current))
      })
    saveQueuesRef.current.set(key, task)

    try {
      await task
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Không thể tự động lưu bản dịch.')
    } finally {
      if (saveQueuesRef.current.get(key) === task) {
        saveQueuesRef.current.delete(key)
        setSavingKeys((current) => {
          const next = new Set(current)
          next.delete(key)
          return next
        })
      }
    }
  }

  const handleAddLanguage = async (localeRaw: string, displayNameRaw: string) => {
    if (!canEdit) return
    const locale = normalizeLocale(localeRaw)
    const displayName = displayNameRaw.trim()
    if (!locale || !displayName) {
      toast.error('Nhập mã ngôn ngữ và tên hợp lệ.')
      return
    }
    if (languages.some((l) => l.locale.toLowerCase() === locale.toLowerCase())) {
      toast.error(`Ngôn ngữ ${displayName} (${locale}) đã tồn tại trong dự án.`)
      return
    }

    try {
      await putLanguages.mutateAsync([
        ...languages.map((l) => ({
          locale: l.locale,
          displayName: l.displayName,
          isDefault: l.isDefault,
        })),
        { locale, displayName, isDefault: false },
      ])
      setAddMenuOpen(false)
      setShowCustomForm(false)
      setCustomLocale('')
      setCustomName('')
      setLangSearch('')
      toast.success(`Đã thêm ngôn ngữ ${displayName}.`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Không thể thêm ngôn ngữ.')
    }
  }

  const handleRemoveLanguage = async (localeToRemove: string, displayName: string) => {
    if (!canEdit) return
    const target = languages.find((l) => l.locale === localeToRemove)
    if (target?.isDefault) {
      toast.error('Không thể xóa ngôn ngữ gốc của dự án.')
      return
    }
    if (!window.confirm(`Bạn có chắc muốn xóa ngôn ngữ "${displayName}" khỏi dự án?`)) {
      return
    }

    const remaining = languages.filter((l) => l.locale !== localeToRemove)
    try {
      await putLanguages.mutateAsync(
        remaining.map((l) => ({
          locale: l.locale,
          displayName: l.displayName,
          isDefault: l.isDefault,
        })),
      )
      toast.success(`Đã xóa ngôn ngữ ${displayName}.`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Không thể xóa ngôn ngữ.')
    }
  }

  const handleSetDefaultLanguage = async (locale: string, displayName: string) => {
    if (!canEdit || putLanguages.isPending) return
    if (
      !window.confirm(
        `Đặt "${displayName}" làm ngôn ngữ gốc? Tất cả widget sẽ dùng nội dung "${displayName}" làm nguồn gốc.`,
      )
    ) {
      return
    }

    try {
      await putLanguages.mutateAsync(
        languages.map((language) => ({
          locale: language.locale,
          displayName: language.displayName,
          isDefault: language.locale === locale,
        })),
      )
      toast.success(`Đã đặt "${displayName}" làm ngôn ngữ gốc.`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Không thể đổi ngôn ngữ gốc.')
    }
  }

  const translateAutomatically = async () => {
    const targetLocales = languages.filter((language) => !language.isDefault).map((language) => language.locale)
    if (!targetLocales.length) {
      toast.info('Hãy thêm ít nhất một ngôn ngữ đích để dịch.')
      return
    }
    try {
      const result = await aiTranslate.mutateAsync({ targetLocales })
      toast.success(result.translated ? `Đã dịch tự động ${result.translated} nội dung.` : 'Bản dịch đã được cập nhật.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Không thể dịch tự động.')
    }
  }

  if (languagesQuery.isLoading || translationsQuery.isLoading) {
    return (
      <div className="grid h-full place-items-center bg-background text-sm text-muted-foreground">
        <div className="flex items-center gap-2.5">
          <Loader2 size={18} className="animate-spin text-primary" />
          <span>Đang tải bảng ngôn ngữ…</span>
        </div>
      </div>
    )
  }

  const requestError = languagesQuery.error ?? translationsQuery.error
  if (requestError) {
    return (
      <div className="grid h-full place-items-center bg-background p-6 text-center" role="alert">
        <div>
          <p className="text-sm font-medium text-destructive">
            {requestError instanceof Error ? requestError.message : 'Không thể tải bảng ngôn ngữ.'}
          </p>
          <Button
            className="mt-3.5"
            variant="outline"
            size="sm"
            onClick={() => void Promise.all([languagesQuery.refetch(), translationsQuery.refetch()])}
          >
            Thử lại
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="relative flex h-full min-h-0 w-full flex-col bg-background text-foreground">
      {/* Header Modal */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-card/90 px-6 backdrop-blur">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-md border border-primary/20 bg-primary/10 text-primary shadow-xs">
            <Languages size={18} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold tracking-tight text-foreground">Bảng ngôn ngữ dự án</h2>
              <Badge variant="secondary" size="sm" className="h-5 px-1.5 text-[11px] font-medium">
                {languages.length} ngôn ngữ
              </Badge>
            </div>
            <p className="text-[11px] text-muted-foreground">
              {visibleGroups.length}/{groups.length} mục văn bản · Tự động lưu bản dịch khi nhập liệu
            </p>
          </div>
        </div>

        {/* Nút X đóng popup ở góc trên bên phải */}
        {onClose && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="h-8 w-8 rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            onClick={onClose}
            aria-label="Đóng popup"
            title="Đóng (Esc)"
          >
            <X size={18} />
          </Button>
        )}
      </header>

      {/* Toolbar công cụ */}
      <div className="shrink-0 border-b border-border/80 bg-muted/30 px-6 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Ô tìm kiếm chuẩn shadcn h-9 với nền trắng */}
          <div className="relative min-w-[280px] flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={15} />
            <Input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value)
                setVisibleCount(40)
              }}
              placeholder="Tìm theo widget, màn hình, nội dung hoặc key…"
              className="h-9 border-slate-200 bg-white pl-9 text-xs shadow-xs dark:border-slate-800 dark:bg-slate-900"
            />
          </div>

          {/* Sắp xếp và nút Dịch AI */}
          <div className="flex items-center gap-2.5">
            <Select
              value={sort}
              onValueChange={(value) => {
                setSort(value as TranslationSort)
                setVisibleCount(40)
              }}
            >
              <SelectTrigger
                className="h-9 w-44 border-slate-200 bg-white text-xs shadow-xs dark:border-slate-800 dark:bg-slate-900"
                aria-label="Sắp xếp bảng"
              >
                <ArrowUpDown size={13} className="mr-1.5 text-muted-foreground" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                <SelectItem value="position">Theo vị trí canvas</SelectItem>
                <SelectItem value="field">Theo tên widget</SelectItem>
                <SelectItem value="key">Theo mã key</SelectItem>
                <SelectItem value="missing">Bản dịch còn thiếu</SelectItem>
              </SelectContent>
            </Select>

            {/* Thêm ngôn ngữ thế giới */}
            <DropdownMenu open={addMenuOpen} onOpenChange={setAddMenuOpen}>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!canEdit || putLanguages.isPending}
                  className="h-9 gap-1.5 border-slate-200 bg-white text-xs font-medium shadow-xs hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900"
                >
                  <Plus size={14} />
                  <span>Thêm ngôn ngữ</span>
                </Button>
              </DropdownMenuTrigger>

              <DropdownMenuContent align="end" className="w-72 p-2 shadow-xl">
                {!showCustomForm ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between px-1">
                      <span className="text-xs font-semibold text-foreground">Ngôn ngữ thế giới</span>
                      <span className="text-[10px] text-muted-foreground">
                        {filteredWorldLanguages.length} ngôn ngữ
                      </span>
                    </div>

                    {/* Tìm kiếm ngôn ngữ */}
                    <div className="relative">
                      <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        value={langSearch}
                        onChange={(e) => setLangSearch(e.target.value)}
                        placeholder="Tìm ngôn ngữ thế giới…"
                        className="h-8 pl-8 text-xs shadow-xs"
                        autoFocus
                      />
                    </div>

                    {/* Danh sách cuộn */}
                    <div className="max-h-56 overflow-y-auto space-y-0.5 pr-0.5">
                      {filteredWorldLanguages.map((item: WorldLanguageOption) => {
                        const alreadyAdded = existingLocales.has(item.locale.toLowerCase())
                        return (
                          <button
                            key={item.locale}
                            type="button"
                            disabled={alreadyAdded || putLanguages.isPending}
                            onClick={() => void handleAddLanguage(item.locale, item.displayName)}
                            className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs transition-colors ${
                              alreadyAdded
                                ? 'cursor-not-allowed opacity-50 bg-muted/30 text-muted-foreground'
                                : 'hover:bg-primary/10 hover:text-primary active:scale-[0.98]'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-1.5">
                              <Globe size={13} className="text-muted-foreground shrink-0" />
                              <span className="font-medium truncate">{item.displayName}</span>
                              <span className="text-[10px] text-muted-foreground truncate">({item.nativeName})</span>
                            </div>
                            <div className="shrink-0 text-right">
                              {alreadyAdded ? (
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                                  <Check size={11} /> Đã có
                                </span>
                              ) : (
                                <code className="rounded-sm bg-muted px-1 text-[9px] font-mono text-muted-foreground">
                                  {item.locale}
                                </code>
                              )}
                            </div>
                          </button>
                        )
                      })}
                      {!filteredWorldLanguages.length && (
                        <p className="py-3 text-center text-xs text-muted-foreground">Không tìm thấy ngôn ngữ nào.</p>
                      )}
                    </div>

                    {/* Nhập tuỳ chỉnh */}
                    <div className="border-t border-border pt-1.5">
                      <button
                        type="button"
                        onClick={() => setShowCustomForm(true)}
                        className="w-full text-center text-[11px] font-medium text-primary hover:underline py-1"
                      >
                        + Nhập mã ngôn ngữ khác (Tùy chỉnh)
                      </button>
                    </div>
                  </div>
                ) : (
                  /* Form nhập tuỳ chỉnh */
                  <div className="space-y-2.5 p-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">Thêm ngôn ngữ tùy chỉnh</span>
                      <button
                        type="button"
                        onClick={() => setShowCustomForm(false)}
                        className="text-[11px] text-muted-foreground hover:text-foreground"
                      >
                        Quay lại
                      </button>
                    </div>
                    <div className="space-y-1.5">
                      <Input
                        value={customLocale}
                        onChange={(e) => setCustomLocale(e.target.value)}
                        placeholder="Mã locale (vd: ja, pt-BR)"
                        className="h-8 text-xs font-mono shadow-xs"
                      />
                      <Input
                        value={customName}
                        onChange={(e) => setCustomName(e.target.value)}
                        placeholder="Tên hiển thị (vd: Tiếng Nhật)"
                        className="h-8 text-xs shadow-xs"
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void handleAddLanguage(customLocale, customName)
                        }}
                      />
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      className="h-8 w-full text-xs font-medium shadow-xs"
                      disabled={putLanguages.isPending || !customLocale || !customName}
                      onClick={() => void handleAddLanguage(customLocale, customName)}
                    >
                      {putLanguages.isPending ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />}
                      <span>Lưu ngôn ngữ</span>
                    </Button>
                  </div>
                )}
              </DropdownMenuContent>
            </DropdownMenu>

            <Button
              type="button"
              variant="default"
              size="sm"
              className="h-9 gap-1.5 px-3.5 text-xs font-medium shadow-xs active:scale-[0.98]"
              disabled={!canEdit || aiTranslate.isPending || savingKeys.size > 0}
              onClick={() => void translateAutomatically()}
            >
              {aiTranslate.isPending ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
              <span>{aiTranslate.isPending ? 'Đang dịch AI…' : 'Dịch tự động AI'}</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Container Bảng Dịch thuật */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-6">
        <div className="relative flex min-h-0 flex-1 overflow-auto rounded-lg border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-[#090f1d]">
          <table className="w-max min-w-full table-fixed border-separate border-spacing-0 text-sm">
            <colgroup>
              <col className="w-[240px]" />
              {languages.map((language) => (
                <col key={language.locale} className="w-[300px]" />
              ))}
            </colgroup>

            {/* Table Header */}
            <thead>
              <tr className="hover:bg-transparent">
                {/* Cột 1: Thông tin Widget/Thuộc tính (Sticky left-0) */}
                <th className="sticky left-0 top-0 z-30 h-11 w-[240px] min-w-[240px] max-w-[240px] border-b border-r border-slate-200 bg-slate-100/95 px-4 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-600 backdrop-blur select-none dark:border-slate-800 dark:bg-slate-900/95 dark:text-slate-300">
                  Mục dịch
                </th>

                {/* Các cột ngôn ngữ: Tiêu đề ngắn gọn, có nút Đặt gốc và Xóa */}
                {languages.map((language) => (
                  <th
                    key={language.locale}
                    className="sticky top-0 z-20 h-11 w-[300px] min-w-[300px] max-w-[300px] border-b border-r border-slate-200 bg-slate-100/95 px-3.5 text-left backdrop-blur select-none dark:border-slate-800 dark:bg-slate-900/95"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                          {language.displayName}
                        </span>
                        {language.isDefault && (
                          <Badge
                            variant="active"
                            size="sm"
                            className="h-4.5 px-1.5 text-[9px] font-semibold tracking-wider"
                          >
                            GỐC
                          </Badge>
                        )}
                      </div>

                      {!language.isDefault && canEdit && (
                        <div className="flex shrink-0 items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            className="h-6 gap-1 px-1.5 text-[10px] text-muted-foreground hover:bg-primary/10 hover:text-primary"
                            disabled={putLanguages.isPending || savingKeys.size > 0}
                            onClick={() => void handleSetDefaultLanguage(language.locale, language.displayName)}
                            title={`Đặt ${language.displayName} làm ngôn ngữ gốc`}
                          >
                            <Star size={11} />
                            <span>Đặt gốc</span>
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            className="h-6 w-6 rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                            disabled={putLanguages.isPending}
                            onClick={() => void handleRemoveLanguage(language.locale, language.displayName)}
                            title={`Xóa ngôn ngữ ${language.displayName}`}
                          >
                            <Trash2 size={12} />
                          </Button>
                        </div>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>

            {/* Table Body */}
            <tbody>
              {renderedGroups.map((group) => (
                <tr key={group.key} className="group transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-900/40">
                  {/* Cột 1: Thông tin Widget/Thuộc tính (Sticky left-0) */}
                  <td className="sticky left-0 z-10 w-[240px] min-w-[240px] max-w-[240px] align-top border-b border-r border-slate-200 bg-white/95 px-3.5 py-2.5 backdrop-blur group-hover:bg-slate-50/95 dark:border-slate-800 dark:bg-[#090f1d]/95 dark:group-hover:bg-slate-900/95">
                    <p
                      className="break-words text-xs font-semibold text-slate-900 dark:text-slate-100"
                      title={group.widget.name}
                    >
                      {group.widget.name}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                      <span className="truncate max-w-[130px]" title={group.screen.name}>
                        {group.screen.name}
                      </span>
                      <span>·</span>
                      <span className="inline-flex shrink-0 items-center rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {propertyLabel(group.property)}
                      </span>
                    </div>
                  </td>

                  {/* Các ô bản dịch */}
                  {languages.map((language) => {
                    const row = group.rows.get(language.locale)
                    const key = cellKey(group.widgetId, group.property, language.locale)
                    const value = drafts[key] ?? row?.value ?? (language.isDefault ? group.sourceValue : '')
                    const saving = savingKeys.has(key)

                    return (
                      <td
                        key={language.locale}
                        className="w-[300px] min-w-[300px] max-w-[300px] align-top border-b border-r border-slate-100 px-2.5 py-2 dark:border-slate-800/70"
                      >
                        {language.isDefault ? (
                          /* Ô ngôn ngữ gốc: Hiển thị dạng khối tham chiếu rõ ràng, xuống dòng tự nhiên */
                          <div
                            className="min-h-[58px] w-full select-text whitespace-pre-wrap break-words rounded-md border border-slate-200/90 bg-slate-50/90 px-3 py-2 text-xs leading-relaxed text-slate-800 shadow-2xs dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-200"
                            title={value || group.sourceValue}
                          >
                            {value || group.sourceValue || (
                              <span className="italic text-muted-foreground/50">(Trống)</span>
                            )}
                          </div>
                        ) : (
                          /* Ô bản dịch đích: Textarea nền trắng tinh, shadow đẹp, xuống dòng tự nhiên không bị giãn */
                          <div className="relative w-full">
                            <Textarea
                              value={value}
                              disabled={!canEdit}
                              aria-label={`${group.widget.name} ${propertyLabel(group.property)} ${language.displayName}`}
                              placeholder="Nhập bản dịch…"
                              rows={2}
                              className={`min-h-[58px] w-full resize-y rounded-md border border-slate-200 bg-white px-3 py-2 text-xs leading-relaxed text-slate-900 shadow-2xs transition-colors placeholder:text-muted-foreground/45 hover:border-slate-300 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100 dark:hover:border-slate-700 ${
                                saving ? 'pr-8' : ''
                              }`}
                              onChange={(event) => setDrafts((current) => ({ ...current, [key]: event.target.value }))}
                              onBlur={(event) => void saveCell(group, language, event.target.value)}
                              onKeyDown={(event) => {
                                if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
                                  event.currentTarget.blur()
                                }
                              }}
                            />
                            {saving && (
                              <span className="pointer-events-none absolute right-2.5 top-2.5">
                                <Loader2 size={13} className="animate-spin text-primary" />
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}

              {/* Khi không tìm thấy nội dung */}
              {!visibleGroups.length && (
                <tr className="hover:bg-transparent">
                  <td
                    colSpan={languages.length + 1}
                    className="h-64 border-b border-slate-200 p-6 align-top dark:border-slate-800"
                  >
                    <div className="flex flex-col items-center pt-14 text-center text-muted-foreground">
                      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-muted/60">
                        <Search size={22} className="text-muted-foreground/70" />
                      </div>
                      <p className="text-sm font-semibold text-foreground">Không tìm thấy nội dung phù hợp</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Thử thay đổi từ khoá tìm kiếm hoặc chuyển điều kiện sắp xếp
                      </p>
                    </div>
                  </td>
                </tr>
              )}

              {/* Hàng tải thêm cuộn vô tận */}
              {(hasMoreRows || canAutoLoadPage) && (
                <tr ref={loadMoreRef} className="h-12 hover:bg-transparent">
                  <td
                    colSpan={languages.length + 1}
                    className="border-b border-slate-200 py-3 text-center text-xs text-muted-foreground bg-slate-50/60 dark:border-slate-800 dark:bg-slate-900/30"
                  >
                    {isFetchingNextPage ? (
                      <span className="inline-flex items-center gap-2 font-medium">
                        <Loader2 size={14} className="animate-spin text-primary" /> Đang tải thêm dữ liệu…
                      </span>
                    ) : (
                      'Cuộn để tải thêm'
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

function toTranslationGroup(field: TranslationField): TranslationGroup {
  return {
    key: field.key,
    widgetId: field.widgetId,
    property: field.property,
    sourceValue: field.sourceValue,
    screen: field.screen,
    widget: field.widget,
    rows: new Map(field.translations.map((translation) => [translation.locale, translation])),
  }
}

function compareGroups(
  left: TranslationGroup,
  right: TranslationGroup,
  sort: TranslationSort,
  languages: ProjectLanguage[],
) {
  if (sort === 'field') return left.widget.name.localeCompare(right.widget.name)
  if (sort === 'key') return left.key.localeCompare(right.key)
  if (sort === 'missing') {
    const targets = languages.filter((language) => !language.isDefault)
    const leftMissing = targets.filter((language) => !left.rows.get(language.locale)?.value.trim()).length
    const rightMissing = targets.filter((language) => !right.rows.get(language.locale)?.value.trim()).length
    if (leftMissing !== rightMissing) return rightMissing - leftMissing
  }
  return `${left.screen.name}\u0000${left.widget.name}\u0000${left.property}`.localeCompare(
    `${right.screen.name}\u0000${right.widget.name}\u0000${right.property}`,
  )
}

function propertyLabel(property: string) {
  const labels: Record<string, string> = {
    text: 'Nội dung',
    label: 'Nhãn',
    title: 'Tiêu đề',
    placeholder: 'Gợi ý nhập',
    description: 'Mô tả',
    tooltip: 'Chú thích',
    unit: 'Đơn vị',
  }
  return labels[property.split('.').at(-1) ?? ''] ?? property
}

function omitKey(values: Record<string, string>, key: string) {
  const next = { ...values }
  delete next[key]
  return next
}
