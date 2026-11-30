import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Project } from '../types'
import { useProjectList } from './useProjectList'

const make = (id: string, archivedAt: string | null = null) =>
  ({ id, name: id, status: 'STOPPED', archivedAt, updatedAt: '2026-11-01T00:00:00Z' }) as unknown as Project

const projects = [make('a'), make('b'), make('c', '2026-11-20T00:00:00Z')]

describe('useProjectList archive scope', () => {
  it('lists only non-archived projects by default and counts both groups', () => {
    const { result } = renderHook(() => useProjectList(projects))
    expect(result.current.scope).toBe('active')
    expect(result.current.visible.map((p) => p.id).sort()).toEqual(['a', 'b'])
    expect(result.current.activeCount).toBe(2)
    expect(result.current.archivedCount).toBe(1)
  })

  it('switches to the archived projects', () => {
    const { result } = renderHook(() => useProjectList(projects))
    act(() => result.current.setScope('archived'))
    expect(result.current.visible.map((p) => p.id)).toEqual(['c'])
  })
})
