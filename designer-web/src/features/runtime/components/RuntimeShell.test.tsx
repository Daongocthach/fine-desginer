import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import { RuntimeShell } from './RuntimeShell'

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router-dom')>()
  return {
    ...actual,
    useParams: () => ({ projectId: 'p-1', screenId: 's-1' }),
    useLocation: () => ({ pathname: '/runtime/p-1', search: '' }),
    useNavigate: () => vi.fn(),
    useSearchParams: () => [new URLSearchParams(), vi.fn()],
  }
})

const accessState = {
  data: { mode: 'PUBLIC', allowAnonymous: true },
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
  useRuntimeTagSource: () => 'poll',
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
      user: { id: 'u-1', username: 'operator', displayName: 'Operator', role: { id: 'r-1', name: 'Vận hành' } },
    }),
}))

vi.mock('../hooks/useRuntimeSession', () => ({
  useRestoreRuntimeSession: vi.fn(),
  useRuntimeLogout: () => vi.fn(),
}))

describe('RuntimeShell', () => {
  beforeEach(() => {
    projectState.data = { id: 'p-1', status: 'RUNNING', activePublicationId: 'pub-1' }
    publicationState.isLoading = false
    publicationState.error = null
    tagValuesState.dataUpdatedAt = Date.now()
  })

  it('renders widgets without the runtime status badge when project is running', () => {
    renderWithProviders(<RuntimeShell designerLogin="route" />)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(screen.queryByText('Dữ liệu live')).not.toBeInTheDocument()
    expect(screen.getByText('25.4')).toBeInTheDocument()
  })

  it('does not mount RuntimeLiveStatus when project is not RUNNING', () => {
    projectState.data = { id: 'p-1', status: 'STOPPED', activePublicationId: 'pub-1' }
    renderWithProviders(<RuntimeShell designerLogin="route" />)
    expect(screen.queryByText('Dữ liệu live')).not.toBeInTheDocument()
  })

  it('renders stale indicator on bound widget when data becomes stale', () => {
    // 10s old updatedAt
    tagValuesState.dataUpdatedAt = Date.now() - 10_000
    const { container } = renderWithProviders(<RuntimeShell designerLogin="route" />)
    const staleWidget = container.querySelector('[data-quality="stale"]')
    expect(staleWidget).not.toBeNull()
  })
})
