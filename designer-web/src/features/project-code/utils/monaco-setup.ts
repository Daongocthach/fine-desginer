import * as monaco from 'monaco-editor'
import { loader } from '@monaco-editor/react'
import { SCADA_CONTEXT_DTS } from './scada-context.utils'

if (typeof window !== 'undefined') {
  // Cấu hình định dạng HTML & CSS
  monaco.html?.htmlDefaults?.setOptions({
    format: {
      tabSize: 2,
      insertSpaces: true,
      wrapLineLength: 120,
      unformatted: 'default',
      contentUnformatted: 'pre,code,textarea',
      indentInnerHtml: true,
      preserveNewLines: true,
      maxPreserveNewLines: 2,
      indentHandlebars: false,
      endWithNewline: false,
      extraLiners: 'head, body, /html',
      wrapAttributes: 'auto',
    },
    suggest: {
      html5: true,
    },
  })

  // Cấu hình định dạng và JavaScript
  monaco.typescript?.javascriptDefaults?.setDiagnosticsOptions({
    noSemanticValidation: false,
    noSyntaxValidation: false,
  })

  monaco.typescript?.javascriptDefaults?.setCompilerOptions({
    target: monaco.typescript.ScriptTarget.ESNext,
    allowNonTextFiles: true,
    // Basic type errors are underlined (e.g. a wrong `ctx` member).
    checkJs: true,
    allowJs: true,
  })

  // Type definitions of `ctx` (ScadaContext), shared with the script host.
  monaco.typescript?.javascriptDefaults?.addExtraLib(SCADA_CONTEXT_DTS, 'ts:scada-context.d.ts')

  loader.config({ monaco })
}

export { monaco }
