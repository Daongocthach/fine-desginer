import * as monaco from 'monaco-editor'
import { loader } from '@monaco-editor/react'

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
    checkJs: false,
    allowJs: true,
  })

  // Bổ sung type definitions cho đối tượng `ctx` trong SCADA Widget
  const scadaCtxDefs = `
/** Ngữ cảnh thực thi cung cấp cho hàm Script của SCADA Widget */
declare interface ScadaContext {
  /** Bản đồ dữ liệu các giá trị Tag SCADA và Widget input */
  values: Record<string, any>;
  /** Chi tiết sự kiện kích hoạt (onClick, onLoad, onChange...) */
  event: { type: string; [key: string]: any };
  /** Cập nhật nội dung hiển thị trong widget HTML liên kết */
  setText: (text: string | number) => void;
  /** Điều hướng sang màn hình SCADA khác trong dự án */
  navigate: (screenId: string) => void;
  /**
   * Ghi giá trị vào biến nội bộ của dự án (tạo ở tab Biến nội bộ). Giá trị phải khớp kiểu
   * của biến (NUMBER, STRING, BOOLEAN, JSON); null để xoá. Resolve khi server đã lưu.
   * @example await ctx.setVar('weather', await (await fetch(url)).json())
   */
  setVar: (name: string, value: any) => Promise<void>;
}
`
  monaco.typescript?.javascriptDefaults?.addExtraLib(scadaCtxDefs, 'ts:scada-context.d.ts')

  loader.config({ monaco })
}

export { monaco }
