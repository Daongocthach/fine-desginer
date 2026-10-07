import { screen, waitFor } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { getProject } from '@/features/projects/services'
import { listDatabaseConnections } from '@/features/database-connections/services'
import type { Project } from '@/features/projects/types'
import { deferred, renderWithProviders } from '@/test/render'
import ProjectDatabasePage from './ProjectDatabasePage'

vi.mock('@/features/projects/services', () => ({ getProject: vi.fn() }))
vi.mock('@/features/database-connections/services', () => ({ listDatabaseConnections: vi.fn() }))

describe('ProjectDatabasePage loading', () => {
  it('starts loading connections before project metadata finishes and hides them if access fails', async () => {
    const project = deferred<Project>()
    vi.mocked(getProject).mockReturnValue(project.promise)
    vi.mocked(listDatabaseConnections).mockResolvedValue({ items: [], total: 0, offset: 0, limit: 20 })

    renderWithProviders(
      <Routes>
        <Route path="/projects/:projectId/database" element={<ProjectDatabasePage />} />
      </Routes>,
      { route: '/projects/project-1/database' },
    )

    await waitFor(() => {
      expect(getProject).toHaveBeenCalled()
      expect(listDatabaseConnections).toHaveBeenCalledWith(
        'project-1',
        expect.objectContaining({ offset: 0 }),
        expect.any(AbortSignal),
      )
    })
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
    project.reject(new Error('Access denied'))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
  })
})
