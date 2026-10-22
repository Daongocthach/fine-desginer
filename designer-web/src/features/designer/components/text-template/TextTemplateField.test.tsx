import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { EditorView } from '@codemirror/view'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import type { TagValueSnapshot } from '@/features/tags/types'
import type { DesignerWidget } from '@/features/widgets/types'
import { SimulatorValuesContext } from '../../hooks/useSimulatorValues'
import {
  DesignerProvider,
  useDesignerStore,
  useDesignerStoreApi,
  type DesignerStoreApi,
} from '../../stores/designer.store'
import { TextTemplateField } from './TextTemplateField'

const tags = [
  { id: 'tag-oven', name: 'Nhiệt độ lò', address: 'Plant.Oven.Temperature', dataType: 'Double' },
  { id: 'tag-room', name: 'Nhiệt độ phòng', address: 'Plant.Room.Temperature', dataType: 'Double' },
  { id: 'tag-run', name: 'Motor running', address: 'Plant.Motor.Running', dataType: 'Boolean' },
]

const tagsQuery = { data: tags as unknown, isLoading: false, error: null as unknown, refetch: vi.fn() }
vi.mock('@/features/tags/hooks', () => ({ useProjectTags: () => tagsQuery }))

// The tag manager popup has its own tests; here it lists the project tags and picks one.
vi.mock('../TagManagerDialog', () => ({
  TagManagerDialog: ({
    open,
    onOpenChange,
    attachedTagIds,
    description,
    onPickTag,
  }: {
    open: boolean
    onOpenChange: (open: boolean) => void
    attachedTagIds?: readonly string[]
    description?: string
    onPickTag: (tag: { id: string; name: string }) => void
  }) =>
    open ? (
      <div role="dialog" aria-label="Quản lý tag">
        {description && <p>{description}</p>}
        {tags.map((tag) => (
          <button
            key={tag.id}
            type="button"
            aria-current={attachedTagIds?.includes(tag.id) ? 'true' : undefined}
            onClick={() => onPickTag(tag)}
          >
            {tag.name}
          </button>
        ))}
        <button type="button" onClick={() => onOpenChange(false)}>
          close-manager
        </button>
      </div>
    ) : null,
}))

beforeAll(() => {
  // jsdom has no layout: CodeMirror and Radix measure through these.
  Range.prototype.getClientRects ??= () => [] as unknown as DOMRectList
  Range.prototype.getBoundingClientRect ??= () => new DOMRect()
  Element.prototype.scrollIntoView ??= () => undefined
  // Radix Select uses pointer capture.
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.releasePointerCapture ??= () => undefined
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
})

afterEach(() => {
  tagsQuery.data = tags
  tagsQuery.isLoading = false
  tagsQuery.error = null
})

function textWidget(config: Record<string, unknown>, bindings: DesignerWidget['bindings'] = []): DesignerWidget {
  return { id: 'w1', type: 'TEXT', x: 0, y: 0, width: 200, height: 40, rotation: 0, zIndex: 0, config, bindings }
}

const reading = (value: unknown) => ({ value, quality: 'Good', timestamp: String(value), datasourceId: 'd' })

function Harness({
  snapshot,
  onStore,
  projectId,
}: {
  snapshot: TagValueSnapshot
  onStore: (store: DesignerStoreApi) => void
  projectId?: string
}) {
  onStore(useDesignerStoreApi())
  const widget = useDesignerStore((state) => state.widgets[0])
  return (
    <SimulatorValuesContext.Provider value={snapshot}>
      <TextTemplateField widget={widget} projectId={projectId} />
    </SimulatorValuesContext.Provider>
  )
}

/**
 * Field inside a real designer store, like the inspector (store updates re-render it).
 * Without a project, tags are picked in the search popover instead of the tag manager.
 */
function setup(widget: DesignerWidget, snapshot: TagValueSnapshot = {}, withProject = true) {
  const projectId = withProject ? 'p1' : undefined
  let store!: DesignerStoreApi
  const capture = (api: DesignerStoreApi) => {
    store = api
  }
  const view = renderWithProviders(
    <DesignerProvider initial={{ widgets: [widget] }}>
      <Harness snapshot={snapshot} onStore={capture} projectId={projectId} />
    </DesignerProvider>,
  )
  const rerenderWithSnapshot = (next: TagValueSnapshot) =>
    view.rerender(
      <DesignerProvider initial={{ widgets: [widget] }}>
        <Harness snapshot={next} onStore={capture} projectId={projectId} />
      </DesignerProvider>,
    )
  const editor = () => EditorView.findFromDOM(view.container.querySelector('.cm-editor') as HTMLElement)!
  const widgetConfig = () => store.getState().widgets[0].config
  return {
    get store() {
      return store
    },
    editor,
    widgetConfig,
    rerenderWithSnapshot,
    unsubscribe: view.unmount,
  }
}

/** Types like a user: a user-event transaction at the current selection. */
function type(view: EditorView, text: string) {
  act(() => {
    view.focus()
    view.dispatch(view.state.replaceSelection(text), { userEvent: 'input.type' })
  })
}

function placeCaret(view: EditorView, anchor: number, head = anchor) {
  act(() => {
    view.focus()
    view.dispatch({ selection: { anchor, head } })
  })
}

describe('TextTemplateField', () => {
  it('starts from the static text, typed text creates a template, and Escape keeps {{ literal', () => {
    const { editor, widgetConfig } = setup(textWidget({ text: 'Giá {{x}}' }))
    expect(editor().state.doc.toString()).toBe('Giá \\{{x}}')
    placeCaret(editor(), editor().state.doc.length)
    type(editor(), ' ok')
    expect(widgetConfig().textTemplate).toEqual({ version: 1, source: 'Giá \\{{x}} ok', variables: [] })
  })

  it('inserts a variable at the caret, styles it and undoes the insert in one step', async () => {
    const user = userEvent.setup()
    const { editor, widgetConfig, store } = setup(textWidget({ text: '' }))
    type(editor(), 'Nhiệt độ:  °C')
    placeCaret(editor(), 'Nhiệt độ: '.length)
    await user.click(screen.getByRole('button', { name: 'Chèn biến từ tag' }))
    const manager = await screen.findByRole('dialog', { name: 'Quản lý tag' })
    await user.click(within(manager).getByText('Nhiệt độ lò'))
    expect(widgetConfig().textTemplate).toEqual({
      version: 1,
      source: 'Nhiệt độ: {{nhiet_do_lo}} °C',
      variables: [{ alias: 'nhiet_do_lo', tagId: 'tag-oven' }],
    })
    await waitFor(() => expect(editor().state.selection.main.head).toBe('Nhiệt độ: {{nhiet_do_lo}}'.length))
    const token = document.querySelector('[data-template-token]')!
    expect(token).toHaveAttribute('data-template-token', 'bound')
    expect(token.className).toContain('text-primary')
    expect(token.className).toContain('underline')
    act(() => store.getState().actions.undo())
    expect(widgetConfig().textTemplate).toMatchObject({ source: 'Nhiệt độ:  °C', variables: [] })
    expect(editor().state.doc.toString()).toBe('Nhiệt độ:  °C')
    act(() => store.getState().actions.redo())
    expect(editor().state.doc.toString()).toBe('Nhiệt độ: {{nhiet_do_lo}} °C')
  })

  it('reuses the alias of a linked tag and appends at the end without a caret', async () => {
    const user = userEvent.setup()
    const { widgetConfig } = setup(
      textWidget({ textTemplate: { version: 1, source: 'A {{t}}', variables: [{ alias: 't', tagId: 'tag-oven' }] } }),
    )
    await user.click(screen.getByRole('button', { name: 'Chèn biến từ tag' }))
    await user.click(await screen.findByText('Nhiệt độ lò'))
    expect(widgetConfig().textTemplate).toMatchObject({
      source: 'A {{t}}{{t}}',
      variables: [{ alias: 't', tagId: 'tag-oven' }],
    })
  })

  it('changes the tag of a clicked token, keeping alias and filters, and returns focus on Escape', async () => {
    const user = userEvent.setup()
    const source = 'T: {{temp | fixed:1}} / {{temp}}'
    const { editor, widgetConfig, store } = setup(
      textWidget({ textTemplate: { version: 1, source, variables: [{ alias: 'temp', tagId: 'tag-oven' }] } }),
      { 'tag-oven': reading(28), 'tag-room': reading(21.25) },
    )
    placeCaret(editor(), 6)
    // Linked tokens read {tag name}.
    expect(document.querySelector('[data-template-token]')).toHaveTextContent('{Nhiệt độ lò}')
    fireEvent.click(document.querySelector('[data-template-token]')!)
    const dialog = await screen.findByRole('dialog', { name: 'Biến: temp' })
    expect(within(dialog).getByText('Áp dụng cho tất cả vị trí dùng biến temp')).toBeInTheDocument()
    // The token menu shows the live value and data type before changing the tag.
    expect(within(dialog).getByText('28.00')).toBeInTheDocument()
    expect(within(dialog).getByText('Double')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Đổi tag' }))
    const manager = await screen.findByRole('dialog', { name: 'Quản lý tag' })
    expect(within(manager).getByText('Biến: temp')).toBeInTheDocument()
    expect(within(manager).getByRole('button', { name: 'Nhiệt độ lò' })).toHaveAttribute('aria-current', 'true')
    await user.click(within(manager).getByText('Nhiệt độ phòng'))
    expect(widgetConfig().textTemplate).toEqual({
      version: 1,
      source,
      variables: [{ alias: 'temp', tagId: 'tag-room' }],
    })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(editor().hasFocus).toBe(true))
    act(() => store.getState().actions.undo())
    expect(widgetConfig().textTemplate).toMatchObject({ variables: [{ alias: 'temp', tagId: 'tag-oven' }] })

    // Alt+Enter inside a token opens the same picker; Escape closes it and focuses the editor.
    placeCaret(editor(), 8)
    fireEvent.keyDown(editor().contentDOM, { key: 'Enter', altKey: true })
    await screen.findByRole('dialog', { name: 'Biến: temp' })
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(editor().hasFocus).toBe(true))
    expect(editor().state.selection.main.head).toBe(8)
  })

  it('sets the decimals of a token from its Format menu', async () => {
    const user = userEvent.setup()
    const { widgetConfig } = setup(
      textWidget({
        textTemplate: {
          version: 1,
          source: 'T: {{temp | fallback:"--"}} °C',
          variables: [{ alias: 'temp', tagId: 'tag-oven' }],
        },
      }),
    )
    fireEvent.click(document.querySelector('[data-template-token]')!)
    const dialog = await screen.findByRole('dialog', { name: 'Biến: temp' })
    await user.click(within(dialog).getByRole('combobox', { name: 'Định dạng' }))
    await user.click(await screen.findByRole('option', { name: '1 số thập phân' }))
    expect(widgetConfig().textTemplate).toMatchObject({ source: 'T: {{temp | fixed:1 | fallback:"--"}} °C' })
  })

  it('has no inline { + } token; the header {+} inserts at the caret while the editor is focused', async () => {
    const user = userEvent.setup()
    const { editor, widgetConfig } = setup(textWidget({ text: '' }))
    expect(document.querySelector('[data-template-insert]')).toBeNull()
    type(editor(), 'Nhiệt độ:  °C')
    placeCaret(editor(), 'Nhiệt độ: '.length)
    const plus = screen.getByRole('button', { name: 'Chèn biến từ tag' })
    expect(plus).toHaveTextContent('{+}')
    await user.click(plus)
    await user.click(await screen.findByText('Nhiệt độ lò'))
    expect(widgetConfig().textTemplate).toMatchObject({
      source: 'Nhiệt độ: {{nhiet_do_lo}} °C',
      variables: [{ alias: 'nhiet_do_lo', tagId: 'tag-oven' }],
    })
  })

  it('appends at the end when the editor is not focused, even with an earlier caret', async () => {
    const user = userEvent.setup()
    const { editor, widgetConfig } = setup(textWidget({ text: '' }))
    type(editor(), 'Nhiệt độ:  °C')
    placeCaret(editor(), 'Nhiệt độ: '.length)
    act(() => editor().contentDOM.blur())
    expect(editor().hasFocus).toBe(false)
    await user.click(screen.getByRole('button', { name: 'Chèn biến từ tag' }))
    await user.click(await screen.findByText('Nhiệt độ lò'))
    expect(widgetConfig().textTemplate).toMatchObject({ source: 'Nhiệt độ:  °C{{nhiet_do_lo}}' })
  })

  it('opens the tag manager straight away when an unlinked variable is clicked', async () => {
    const user = userEvent.setup()
    const { widgetConfig } = setup(
      textWidget({ textTemplate: { version: 1, source: 'T: {{temperature}}', variables: [] } }),
    )
    fireEvent.click(document.querySelector('[data-template-token]')!)
    const manager = await screen.findByRole('dialog', { name: 'Quản lý tag' })
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(within(manager).getByText('Biến: temperature')).toBeInTheDocument()
    await user.click(within(manager).getByText('Nhiệt độ phòng'))
    expect(widgetConfig().textTemplate).toEqual({
      version: 1,
      source: 'T: {{temperature}}',
      variables: [{ alias: 'temperature', tagId: 'tag-room' }],
    })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('unlinks a variable but keeps its syntax, which then shows as unlinked', async () => {
    const user = userEvent.setup()
    const { widgetConfig } = setup(
      textWidget({
        textTemplate: { version: 1, source: '{{temp}}', variables: [{ alias: 'temp', tagId: 'tag-oven' }] },
      }),
    )
    fireEvent.click(document.querySelector('[data-template-token]')!)
    await user.click(await screen.findByRole('button', { name: 'Bỏ liên kết' }))
    expect(widgetConfig().textTemplate).toEqual({ version: 1, source: '{{temp}}', variables: [] })
    expect(document.querySelector('[data-template-token]')).toHaveAttribute('data-template-token', 'unbound')
    expect(screen.getByText(/Biến temp chưa được liên kết với tag\./)).toBeInTheDocument()
  })

  it('shows syntax errors near the editor without changing the source', () => {
    const source = '{{temp | round}} {{x | fixed:20}} {{y'
    const { editor } = setup(textWidget({ textTemplate: { version: 1, source, variables: [] } }))
    expect(screen.getByText('Không hỗ trợ bộ lọc round.')).toBeInTheDocument()
    expect(screen.getByText('fixed cần số nguyên từ 0 đến 10.')).toBeInTheDocument()
    expect(screen.getByText('Thiếu dấu đóng }}.')).toBeInTheDocument()
    expect(editor().state.doc.toString()).toBe(source)
    expect(document.querySelector('[data-template-token="invalid"]')?.className).toContain('decoration-wavy')
  })

  it('copies help samples without editing, reports clipboard failures and inserts samples', async () => {
    const user = userEvent.setup()
    const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('denied'))
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    const { editor, widgetConfig } = setup(textWidget({ text: 'A' }))
    await user.click(screen.getByRole('button', { name: 'Trợ giúp cú pháp biến' }))
    await user.click(await screen.findByRole('button', { name: 'Copy mẫu Số chữ số thập phân' }))
    expect(writeText).toHaveBeenCalledWith('{{temp | fixed:1}}')
    expect(await screen.findByText('Đã copy', { selector: 'button' })).toBeInTheDocument()
    expect(editor().state.doc.toString()).toBe('A')
    expect(widgetConfig().textTemplate).toBeUndefined()
    await user.click(screen.getByRole('button', { name: 'Copy mẫu Giá trị khi mất dữ liệu' }))
    expect(await screen.findByText('Không copy được', { selector: 'button' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Trình duyệt không cho phép truy cập clipboard')

    // "Insert" puts the sample at the end and, its alias being unlinked, opens tag selection instead of the help.
    await user.click(screen.getByRole('button', { name: 'Chèn mẫu Số chữ số thập phân' }))
    expect(widgetConfig().textTemplate).toMatchObject({ source: 'A{{temp | fixed:1}}', variables: [] })
    await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(1))
    const manager = screen.getByRole('dialog', { name: 'Quản lý tag' })
    expect(within(manager).getByText('Biến: temp')).toBeInTheDocument()
    await user.click(within(manager).getByText('Nhiệt độ lò'))
    expect(widgetConfig().textTemplate).toMatchObject({
      source: 'A{{temp | fixed:1}}',
      variables: [{ alias: 'temp', tagId: 'tag-oven' }],
    })
  })

  it('pastes plain text only and groups typing of one focus session into one undo step', () => {
    const { editor, widgetConfig, store } = setup(textWidget({ text: '' }))
    act(() => editor().focus())
    fireEvent.paste(editor().contentDOM, {
      clipboardData: {
        getData: (format: string) => (format === 'text/plain' ? 'Dòng 1\nDòng 2' : '<b>HTML</b>'),
        types: ['text/plain', 'text/html'],
      },
    })
    expect(editor().state.doc.toString()).toBe('Dòng 1\nDòng 2')
    type(editor(), '!')
    type(editor(), '!')
    expect(widgetConfig().textTemplate).toMatchObject({ source: 'Dòng 1\nDòng 2!!' })
    act(() => store.getState().actions.undo())
    expect(widgetConfig().textTemplate).toBeUndefined()
    expect(editor().state.doc.toString()).toBe('')
  })

  it('turns a template back into static text in one undo step', async () => {
    const user = userEvent.setup()
    const { widgetConfig, store } = setup(
      textWidget({ text: 'old', textTemplate: { version: 1, source: 'T \\{{x}} {{t}}', variables: [] } }),
    )
    await user.click(screen.getByRole('button', { name: 'Tùy chọn nội dung' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Chuyển về văn bản tĩnh' }))
    expect(widgetConfig()).toEqual({ text: 'T {{x}} {{t}}' })
    act(() => store.getState().actions.undo())
    expect(widgetConfig().textTemplate).toBeDefined()
  })
})

describe('TextTemplateField with a legacy text binding', () => {
  it('keeps the legacy editor and converts an equivalent binding in one undo step', async () => {
    const user = userEvent.setup()
    const legacy = textWidget({ text: 'Lò' }, [
      { property: 'text', tagId: 'tag-oven', transform: { format: 'T: {value} °C' } },
      { property: 'color', tagId: 'tag-run' },
    ])
    const { store, widgetConfig } = setup(legacy)
    expect(screen.getByDisplayValue('Lò')).toBeInTheDocument()
    expect(screen.getByText(/tag Nhiệt độ lò \(cách cũ\)/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Chuyển sang template' }))
    expect(widgetConfig().textTemplate).toEqual({
      version: 1,
      source: 'T: {{nhiet_do_lo}} °C',
      variables: [{ alias: 'nhiet_do_lo', tagId: 'tag-oven' }],
    })
    expect(store.getState().widgets[0].bindings).toEqual([{ property: 'color', tagId: 'tag-run' }])
    expect(await screen.findByRole('button', { name: 'Chèn biến từ tag' })).toBeInTheDocument()
    act(() => store.getState().actions.undo())
    expect(store.getState().widgets[0].bindings).toHaveLength(2)
    expect(widgetConfig().textTemplate).toBeUndefined()
  })

  it('asks before converting a binding whose transform cannot be kept', async () => {
    const user = userEvent.setup()
    const legacy = textWidget({ text: 'Lò' }, [
      {
        property: 'text',
        tagId: 'tag-oven',
        transform: { decimals: 1, scale: 2, rules: [{ op: '>', value: 1, result: 'Hi' }] },
      },
    ])
    const { widgetConfig } = setup(legacy)
    await user.click(screen.getByRole('button', { name: 'Chuyển sang template' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText(/Hệ số, offset/)).toBeInTheDocument()
    expect(within(dialog).getByText(/Quy tắc ánh xạ/)).toBeInTheDocument()
    expect(widgetConfig().textTemplate).toBeUndefined()
    await user.click(within(dialog).getByRole('button', { name: 'Chuyển đổi' }))
    expect(widgetConfig().textTemplate).toMatchObject({ source: '{{nhiet_do_lo | fixed:1 | fallback:"Lò"}}' })
  })
})

describe('TagSearchCommand states (no project)', () => {
  it('shows loading, errors with retry and empty projects', async () => {
    const user = userEvent.setup()
    tagsQuery.isLoading = true
    tagsQuery.data = undefined
    const first = setup(textWidget({ text: '' }), {}, false)
    await user.click(screen.getByRole('button', { name: 'Chèn biến từ tag' }))
    expect(await screen.findByText('Đang tải tag…')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    first.unsubscribe()

    tagsQuery.isLoading = false
    tagsQuery.error = new Error('500')
    const second = setup(textWidget({ text: '' }), {}, false)
    await user.click(screen.getByRole('button', { name: 'Chèn biến từ tag' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Không thể tải danh sách tag.')
    await user.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(tagsQuery.refetch).toHaveBeenCalled()
    second.unsubscribe()

    tagsQuery.error = null
    tagsQuery.data = []
    setup(textWidget({ text: '' }), {}, false)
    await user.click(screen.getByRole('button', { name: 'Chèn biến từ tag' }))
    expect(await screen.findByText('Dự án chưa có tag.')).toBeInTheDocument()
  })

  it('navigates results with the arrow keys and searches addresses', async () => {
    const user = userEvent.setup()
    const { widgetConfig } = setup(textWidget({ text: '' }), {}, false)
    await user.click(screen.getByRole('button', { name: 'Chèn biến từ tag' }))
    await user.type(await screen.findByRole('combobox', { name: 'Tìm tag' }), 'plant.')
    expect(screen.getAllByRole('option')).toHaveLength(3)
    await user.keyboard('{ArrowDown}{ArrowDown}{Enter}')
    expect(widgetConfig().textTemplate).toMatchObject({ variables: [{ alias: 'motor_running', tagId: 'tag-run' }] })
  })
})
