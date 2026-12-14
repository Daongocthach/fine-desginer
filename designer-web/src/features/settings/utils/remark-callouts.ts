export type CalloutKind = 'note' | 'tip' | 'warning'

interface MdNode {
  type: string
  value?: string
  children?: MdNode[]
  data?: { hProperties?: Record<string, unknown> }
}

const MARKER = /^\[!(NOTE|TIP|WARNING)\][ \t]*\n?/i

/** Reads the kind of a callout blockquote (`> [!TIP]`) and removes the marker from its text. */
function takeMarker(blockquote: MdNode): CalloutKind | null {
  const paragraph = blockquote.children?.[0]
  const text = paragraph?.type === 'paragraph' ? paragraph.children?.[0] : undefined
  if (!paragraph || text?.type !== 'text' || !text.value) return null
  const match = MARKER.exec(text.value)
  if (!match) return null
  text.value = text.value.slice(match[0].length)
  if (!text.value) paragraph.children?.shift()
  if (paragraph.children?.[0]?.type === 'break') paragraph.children.shift()
  if (!paragraph.children?.length) blockquote.children?.shift()
  return match[1].toLowerCase() as CalloutKind
}

function visit(node: MdNode) {
  if (node.type === 'blockquote') {
    const kind = takeMarker(node)
    if (kind) node.data = { ...node.data, hProperties: { ...node.data?.hProperties, dataCallout: kind } }
  }
  node.children?.forEach(visit)
}

/** Remark plugin: GitHub-style callouts (`> [!NOTE]`, `> [!TIP]`, `> [!WARNING]`) become blockquotes with a `dataCallout` property. */
export function remarkCallouts() {
  return (tree: MdNode) => visit(tree)
}
