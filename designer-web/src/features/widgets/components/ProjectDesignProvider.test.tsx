import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '@/test/render'
import type { DesignerWidget } from '../types'
import { ProjectDesignProvider } from './ProjectDesignProvider'
import { WidgetRenderer } from './WidgetRenderer'

const text = (config: Record<string, unknown>): DesignerWidget => ({
  id: 't1',
  type: 'TEXT',
  name: 'T',
  x: 0,
  y: 0,
  width: 200,
  height: 40,
  rotation: 0,
  zIndex: 0,
  config,
})

describe('ProjectDesignProvider', () => {
  it('draws a widget’s named style, with the widget’s own values on top', () => {
    const styles = [{ id: 'h1', name: 'Heading', type: 'TEXT', config: { fontSize: 24, fontWeight: 700 } }]
    renderWithProviders(
      <ProjectDesignProvider project={{ widgetStyles: styles }}>
        <WidgetRenderer widget={text({ text: 'Title', styleId: 'h1', fontWeight: 400 })} />
      </ProjectDesignProvider>,
    )
    expect(screen.getByText('Title')).toHaveStyle({ fontSize: '24px', fontWeight: '400' })
  })
})
