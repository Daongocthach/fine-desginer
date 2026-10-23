import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import { RuntimeShell } from './RuntimeShell'

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router-dom')>()
  return {
    ...actual,
    useParams: () => ({ projectId: 'p-1', screenId: 's-1' }),
    useNavigate: () => vi.fn(),
    useSearchParams: () => [new URLSearchParams(), vi.fn()],
  }
})

const accessState = {
  data: { projectId: 'p-1', projectName: 'Line 1', loginScreenId: null, allowRegister: false, requireApproval: true },
  error: null,
}

const projectState = {
  data: { id: 'p-1', status: 'RUNNING', activePublicationId: 'pub-1' },
  error: null,
}

const publicationState = {
  data: {
    id: 'pub-1',
    snapshot: {
      project: { id: 'p-1', defaultScreenId: 's-1' },
      screens: [{ id: 's-1', name: 'Main', width: 800, height: 600, projectId: 'p-1' }],
      widgetsByScreen: {
        's-1': [
          {
            id: 'w-1',
            name: 'Status',
            type: 'TEXT',
            x: 0,
            y: 0,
            width: 100,
            height: 30,
            config: { text: 'Temp' },
            bindings: [{ property: 'text', tagId: 'tag-1', bindingType: 'READ' }],
          },
        ],
      },
      languages: [],
      translations: [],
      codeAssets: {},
    },
  },
  isLoading: false,
  error: null,
}

const tagValuesState = {
  data: {
    values: {
      'tag-1': { value: '25.4', quality: 'GOOD', timestamp: '2026-10-07T00:00:00Z', datasourceId: 'ds-1' },
    },
    errors: [],
  },
  error: null,
  isFetching: false,
  dataUpdatedAt: Date.now(),
}

vi.mock('../hooks/useRuntimeData', () => ({
  useRuntimeAccess: () => accessState,
  useRuntimeState: () => projectState,
  useRuntimePublication: () => publicationState,
  RUNTIME_TAG_SOURCE: {},
  useRuntimeTagWriter: () => vi.fn().mockResolvedValue(true),
  useRuntimeTagListData: () => ({}),
  useRuntimeDataTableSource: () => ({}),
}))

vi.mock('@/features/tags/hooks', () => ({
  useTagValues: () => tagValuesState,
}))

vi.mock('../stores/runtime-session.store', () => ({
  useRuntimeSessionStore: (selector: (state: unknown) => unknown) =>
    selector({
      projectId: 'p-1',
      status: 'authenticated',
      user: {
        id: 'u-1',
        employeeCode: 'NV001',
        department: 'Sản xuất',
        workshop: 'Xưởng 1',
        roleId: 'r-1',
        role: { id: 'r-1', code: 'OPERATOR', name: 'Vận hành', permissions: ['tags.write'] },
      },
    }),
}))

const login = vi.fn()
vi.mock('../hooks/useRuntimeSession', () => ({
  useRestoreRuntimeSession: vi.fn(),
  useRuntimeLogin: () => ({ mutateAsync: login }),
  useRuntimeRegister: () => ({ mutateAsync: vi.fn() }),
  useRuntimeLogout: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }),
}))

describe('RuntimeShell', () => {
  beforeEach(() => {
    projectState.data = { id: 'p-1', status: 'RUNNING', activePublicationId: 'pub-1' }
    publicationState.isLoading = false
    publicationState.error = null
    tagValuesState.dataUpdatedAt = Date.now()
  })

  it('renders widgets without the runtime status badge when project is running', () => {
    renderWithProviders(<RuntimeShell />)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(screen.queryByText('Dữ liệu live')).not.toBeInTheDocument()
    expect(screen.getByText('25.4')).toBeInTheDocument()
  })

  it('does not mount RuntimeLiveStatus when project is not RUNNING', () => {
    projectState.data = { id: 'p-1', status: 'STOPPED', activePublicationId: 'pub-1' }
    renderWithProviders(<RuntimeShell />)
    expect(screen.queryByText('Dữ liệu live')).not.toBeInTheDocument()
  })

  it('renders stale indicator on bound widget when data becomes stale', () => {
    // 10s old updatedAt
    tagValuesState.dataUpdatedAt = Date.now() - 10_000
    const { container } = renderWithProviders(<RuntimeShell />)
    const staleWidget = container.querySelector('[data-quality="stale"]')
    expect(staleWidget).not.toBeNull()
  })

  it('tells the account when its role may open no screen', () => {
    const screens = publicationState.data.snapshot.screens
    publicationState.data.snapshot.screens = []
    renderWithProviders(<RuntimeShell />)
    expect(screen.getByRole('alert')).toHaveTextContent('Role của bạn không được mở màn hình nào')
    // A signed-in account that reaches no screen can still sign out.
    expect(screen.getByRole('button', { name: 'Đăng xuất' })).toBeInTheDocument()
    publicationState.data.snapshot.screens = screens
  })
})
