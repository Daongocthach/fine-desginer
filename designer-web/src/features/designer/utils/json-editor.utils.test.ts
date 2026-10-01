import { describe, expect, it } from 'vitest'
import { analyzeDesignerJson, findDesignerJsonIssues, findJsonErrorOffset } from './json-editor.utils'

const paths = (document: unknown) => findDesignerJsonIssues(document).map((issue) => issue.path)

describe('JSON editor validation', () => {
  it('accepts a valid document with extra fields and the position shape', () => {
    expect(
      paths({
        screen: { name: 'Main', custom: true },
        widgets: [
          { id: 'g', type: 'GROUP', x: 0, y: 0, width: 100, height: 50, extension: { a: 1 } },
          { id: 'c', type: 'TEXT', parentWidgetId: 'g', position: { x: 1, y: 1, width: 10, height: 10, zIndex: 2 } },
          { type: 'CUSTOM_WIDGET' },
        ],
      }),
    ).toEqual([])
    expect(paths([{ type: 'TEXT' }])).toEqual([])
  })

  it('reports field paths for invalid numbers', () => {
    expect(
      paths({
        widgets: [
          { type: 'TEXT', width: 0, height: '10', x: Infinity },
          { type: 'TEXT', position: { zIndex: 1.5 } },
        ],
      }),
    ).toEqual(['widgets[0].x', 'widgets[0].width', 'widgets[0].height', 'widgets[1].position.zIndex'])
  })

  it('reports duplicate IDs, unknown or own parents and cycles', () => {
    const issues = findDesignerJsonIssues({
      widgets: [
        { id: 'a', type: 'TEXT' },
        { id: 'a', type: 'TEXT' },
        { id: 'b', type: 'TEXT', parentWidgetId: 'missing' },
        { id: 'c', type: 'TEXT', parentWidgetId: 'c' },
        { id: 'd', type: 'GROUP', parentWidgetId: 'e' },
        { id: 'e', type: 'GROUP', parentWidgetId: 'd' },
      ],
    })
    expect(issues.map((issue) => issue.path)).toEqual([
      'widgets[1].id',
      'widgets[2].parentWidgetId',
      'widgets[3].parentWidgetId',
      'widgets[4].parentWidgetId',
    ])
    expect(issues.at(-1)?.message).toContain('d → e')
  })

  it('parses once and separates syntax, structure and validator problems', () => {
    expect(analyzeDesignerJson('{"widgets": [}')).toMatchObject({ document: null, issues: [] })
    expect(analyzeDesignerJson('{"widgets": [}').syntaxError?.message).toBeTruthy()

    const analysis = analyzeDesignerJson('{"widgets": [{"type": ""}]}', () => ['project rule'])
    expect(analysis.syntaxError).toBeNull()
    expect(analysis.issues.map((issue) => issue.kind)).toEqual(['structure', 'validator'])
  })

  it('locates syntax errors when the engine does not', () => {
    expect(findJsonErrorOffset('{"a": [1, 2]}')).toBeNull()
    expect(findJsonErrorOffset('{\n  "a": oops\n}')).toBe(9)
    expect(findJsonErrorOffset('{"a": 1,}')).toBe(8)
    expect(findJsonErrorOffset('{"a": "x\\q"}')).toBe(9)
    expect(findJsonErrorOffset('[1] 2')).toBe(4)
    expect(analyzeDesignerJson('{\n  "widgets": [\n    oops\n  ]\n}').syntaxError).toMatchObject({ line: 3, column: 5 })
  })
})
