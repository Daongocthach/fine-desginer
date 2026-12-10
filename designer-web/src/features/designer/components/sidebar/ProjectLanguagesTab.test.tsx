import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ProjectLanguagesTab } from './ProjectLanguagesTab'

const { setDefaultLanguage } = vi.hoisted(() => ({ setDefaultLanguage: vi.fn() }))

vi.mock('@/features/projects/hooks/useProjectLocalization', () => ({
  useProjectGlossary: () => ({
    data: [
      { key: 'start', texts: { vi: 'Khởi động', en: 'Start' } },
      { key: 'stop', texts: { vi: 'Dừng', en: '  ' } },
      { key: 'pause', texts: { vi: '', en: 'Pause' } },
      { key: 'ready', texts: { vi: 'Sẵn sàng' } },
    ],
    error: null,
  }),
  useProjectLanguages: () => ({
    data: [
      { locale: 'vi', displayName: 'Tiếng Việt', isDefault: true },
      { locale: 'en', displayName: 'English', isDefault: false },
    ],
    isLoading: false,
    error: null,
  }),
}))
vi.mock('@/features/projects/hooks/useProjectLanguageActions', () => ({
  useProjectLanguageActions: () => ({ languagesPending: false, addLanguage: vi.fn(), setDefaultLanguage }),
}))

describe('ProjectLanguagesTab', () => {
  it('lists supported languages and only requests the translation editor after clicking edit', () => {
    const onEditTranslations = vi.fn()
    render(<ProjectLanguagesTab projectId="project-1" canEdit onEditTranslations={onEditTranslations} />)
    expect(screen.getByText('Tiếng Việt')).toBeInTheDocument()
    expect(screen.getByText('English')).toBeInTheDocument()
    expect(screen.getByText(/3 từ · vi/)).toBeInTheDocument()
    expect(screen.getByText(/2 từ · en/)).toBeInTheDocument()
    // The default language is marked; the others offer "set default".
    expect(screen.getByText('Tiếng Việt').closest('li')).toHaveAttribute('aria-current', 'true')
    expect(screen.queryByRole('button', { name: 'Đặt Tiếng Việt làm ngôn ngữ mặc định' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Đặt English làm ngôn ngữ mặc định' }))
    expect(setDefaultLanguage).toHaveBeenCalledWith('en', 'English')
    expect(onEditTranslations).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Sửa bảng dịch' }))
    expect(onEditTranslations).toHaveBeenCalledOnce()
    fireEvent.click(screen.getByRole('button', { name: 'Mở bảng dịch English' }))
    expect(onEditTranslations).toHaveBeenCalledTimes(2)
  })
})
