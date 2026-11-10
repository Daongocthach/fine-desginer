import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import type { TextTemplateConfig } from '@/features/widgets/types'
import { glossaryToken } from '@/features/projects/utils/project-glossary.utils'
import { TEXT_TEMPLATE_MAX_SOURCE_LENGTH } from '@/features/widgets/utils/text-template'
import { FOCUS_TEXT_TEMPLATE_EVENT, INSERT_GLOSSARY_TOKEN_EVENT, type GlossaryTokenRequest } from '../../constants/text-template.constants'
import { useInspectorSection } from '../../hooks/useInspectorSections'
import { withGlossaryToken } from '../../utils/glossary-token.utils'
import { replaceSourceRange } from '../../utils/text-template-field.utils'
import type { TextTemplateEditorHandle } from './TextTemplateEditor'

/** Focus request for this widget's template: opens the Content section, highlights and focuses the editor. Returns the highlight flag. */
export function useTemplateFocusRequest(
  widgetId: string,
  hostRef: RefObject<HTMLDivElement | null>,
  editorRef: RefObject<TextTemplateEditorHandle | null>,
): boolean {
  const [, setContentSectionOpen] = useInspectorSection('design.content', true)
  const [highlighted, setHighlighted] = useState(false)

  useEffect(() => {
    let timer: number | undefined
    const focusEditor = (event: Event) => {
      if ((event as CustomEvent<{ widgetId?: string }>).detail?.widgetId !== widgetId) return

      // Ensure the Design -> Content section is open
      setContentSectionOpen(true)

      // Highlight the content field with a soft visual ring
      setHighlighted(true)
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setHighlighted(false), 2000)

      // Smoothly scroll the content section / field into view in the inspector
      const scrollToField = () => {
        const sectionEl =
          hostRef.current?.closest('[data-inspector-section]') || hostRef.current?.closest('section') || hostRef.current
        sectionEl?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        editorRef.current?.focus()
        editorRef.current?.setSelection(Number.MAX_SAFE_INTEGER)
      }

      scrollToField()
      window.requestAnimationFrame(scrollToField)
    }
    window.addEventListener(FOCUS_TEXT_TEMPLATE_EVENT, focusEditor)
    return () => {
      window.removeEventListener(FOCUS_TEXT_TEMPLATE_EVENT, focusEditor)
      window.clearTimeout(timer)
    }
  }, [setContentSectionOpen, widgetId, hostRef, editorRef])

  return highlighted
}

/** Glossary term requests for this widget: inserted at the caret, or at the end of the text. */
export function useGlossaryInsertion({
  widgetId,
  documentLocked,
  source,
  base,
  editorRef,
  commit,
}: {
  widgetId: string
  documentLocked: boolean
  source: string
  base: TextTemplateConfig
  editorRef: RefObject<TextTemplateEditorHandle | null>
  commit: (next: TextTemplateConfig, cursor?: number) => void
}) {
  const insertGlossaryRef = useRef<(request: GlossaryTokenRequest) => boolean>(() => false)
  useLayoutEffect(() => {
    insertGlossaryRef.current = ({ key, texts }) => {
      if (documentLocked) return false
      const selection = editorRef.current?.getSelection()
      if (!selection) {
        const next = withGlossaryToken(source, key, texts)
        if (next === null || next.length > TEXT_TEMPLATE_MAX_SOURCE_LENGTH) return false
        commit({ ...base, source: next }, next.length)
        return true
      }
      const result = replaceSourceRange(source, selection.from, selection.to, glossaryToken(key))
      if (!result) return false
      commit({ ...base, source: result.source }, result.cursor)
      return true
    }
  })
  useEffect(() => {
    const insert = (event: Event) => {
      const request = (event as CustomEvent<GlossaryTokenRequest>).detail
      if (request?.widgetId !== widgetId) return
      if (insertGlossaryRef.current(request)) event.preventDefault()
    }
    window.addEventListener(INSERT_GLOSSARY_TOKEN_EVENT, insert)
    return () => window.removeEventListener(INSERT_GLOSSARY_TOKEN_EVENT, insert)
  }, [widgetId])
}
