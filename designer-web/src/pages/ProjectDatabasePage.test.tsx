import { screen } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { useDesignerPreferences } from '@/features/designer/stores/designer-preferences.store'
import { renderWithProviders } from '@/test/render'
import ProjectDatabasePage from './ProjectDatabasePage'

describe('ProjectDatabasePage', () => {
  beforeEach(() => {
    useDesignerPreferences.getState().setPreference('leftSidebarTab', 'widgets')
    useDesignerPreferences.getState().setPreference('leftSidebarOpen', false)
  })

  it('opens the Database panel of the designer sidebar and redirects to the project', async () => {
    renderWithProviders(
      <Routes>
        <Route path="/projects/:projectId/database" element={<ProjectDatabasePage />} />
        <Route path="/projects/:projectId" element={<p>project-opened</p>} />
      </Routes>,
      { route: '/projects/project-1/database' },
    )

    expect(await screen.findByText('project-opened')).toBeInTheDocument()
    expect(useDesignerPreferences.getState().leftSidebarTab).toBe('database')
    expect(useDesignerPreferences.getState().leftSidebarOpen).toBe(true)
  })
})
