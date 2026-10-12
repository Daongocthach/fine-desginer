import type { PropsWithChildren } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { DesignerWidget } from '@/features/widgets/types'
import { createTestQueryClient } from '@/test/render'
import { DesignerProvider, useDesignerStoreApi } from '../stores/designer.store'
import { useDesignerCommands } from './useDesignerCommands'

const table: DesignerWidget = {
  id: 't',
  type: 'TAG_TABLE',
  name: 'Table',
  x: 0,
  y: 0,
  width: 300,
  height: 200,
  rotation: 0,
  zIndex: 0,
  config: {},
}

function setup() {
  const queryClient = createTestQueryClient()
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>
      <DesignerProvider
        initial={{ screen: { id: 's', projectId: 'p', name: 'S', width: 800, height: 600 }, widgets: [table] }}
      >
        {children}
      </DesignerProvider>
    </QueryClientProvider>
  )
  return renderHook(() => ({ commands: useDesignerCommands(), store: useDesignerStoreApi() }), { wrapper })
}

describe('useDesignerCommands with a selected table cell', () => {
  it('goes back from the cell to the table on Escape, then clears the selection', () => {
    const { result } = setup()
    act(() => result.current.store.getState().actions.selectTableCell('t', 'b:r1:c1'))

    act(() => result.current.commands.clearSelection())
    expect(result.current.store.getState()).toMatchObject({ selectedIds: ['t'], selectedCell: null })

    act(() => result.current.commands.clearSelection())
    expect(result.current.store.getState().selectedIds).toEqual([])
  })

  it('does not delete the table while one of its cells is selected', () => {
    const { result } = setup()
    act(() => result.current.store.getState().actions.selectTableCell('t', 'b:r1:c1'))
    act(() => result.current.commands.deleteSelection())
    expect(result.current.store.getState().widgets).toHaveLength(1)

    act(() => result.current.store.getState().actions.clearTableCell())
    act(() => result.current.commands.deleteSelection())
    expect(result.current.store.getState().widgets).toHaveLength(0)
  })

  it('adjusts the font size of selected widgets', () => {
    const { result } = setup()
    act(() => result.current.store.getState().actions.select(['t']))
    act(() => result.current.commands.adjustFontSize(4))
    expect(result.current.store.getState().widgets[0].config.fontSize).toBe(20)

    act(() => result.current.commands.adjustFontSize(-2))
    expect(result.current.store.getState().widgets[0].config.fontSize).toBe(18)
  })
})
