import type { TFunction } from 'i18next'
import type { CodeAsset, CodeUsage } from '../types'

/** Content of a new file: a styled card for HTML, a `main` handler for scripts. */
export function starterSource(kind: CodeAsset['kind'], t: TFunction): string {
  if (kind === 'HTML') {
    return [
      '<style>',
      '  .card {',
      '    margin: 0;',
      '    font-family: system-ui, sans-serif;',
      '    padding: 16px;',
      '    border-radius: 8px;',
      '    background: rgba(255, 255, 255, 0.05);',
      '    border: 1px solid rgba(255, 255, 255, 0.1);',
      '  }',
      '  .title {',
      '    font-size: 16px;',
      '    font-weight: 600;',
      '    margin: 0 0 8px 0;',
      '  }',
      '  .val {',
      '    font-size: 24px;',
      '    font-weight: bold;',
      '    color: #38bdf8;',
      '  }',
      '</style>',
      '',
      '<div class="card">',
      '  <div class="title">SCADA Widget</div>',
      `  <div class="val" data-value="value">${t('codeEditor.templates.noData')}</div>`,
      '</div>',
      '',
    ].join('\n')
  }
  return [
    '/**',
    ` * ${t('codeEditor.templates.handlerComment')}`,
    ' * @param {ScadaContext} ctx',
    ' */',
    'export async function main(ctx) {',
    '  const eventType = ctx.event?.type || "unknown";',
    `  ctx.setText(${JSON.stringify(t('codeEditor.templates.eventMessage'))} + eventType);`,
    `  ctx.log(${JSON.stringify(t('scripts.template.logMessage'))}, ctx.values);`,
    `  // ${t('scripts.template.writeTagComment')}`,
    '  // await ctx.writeTag("<tag-id>", true);',
    `  // ${t('scripts.template.setVarComment')}`,
    '  // await ctx.setVar("lastEvent", eventType);',
    `  // ${t('scripts.template.widgetComment')}`,
    '  // ctx.widget("Pump 1").set({ background: "#16a34a" });',
    '}',
    '',
  ].join('\n')
}

export const CODE_CLASS_NAME = 'rounded bg-muted px-1.5 py-0.5 text-foreground font-mono'

/** Marker owners: live parse of the editor content, and the last server rejection. */
/** Monaco needs a literal family name; keep in sync with `--font-mono` in globals.css. */
export const MONACO_FONT_FAMILY = "'JetBrains Mono Variable', ui-monospace, monospace"

/** Surface colours of Monaco's built-in themes, so the frame around the editor matches it. */
export const MONACO_SURFACES: Record<
  'vs-dark' | 'light',
  { background: string; foreground: string; statusBar?: string }
> = {
  'vs-dark': { background: '#1e1e1e', foreground: '#d4d4d4', statusBar: '#181818' },
  light: { background: '#ffffff', foreground: '#000000' },
}

/** "Pump 1 (Main)", "Main (screen)", "Project start": where a usage is, for confirmations. */
export function usageLabel(usage: CodeUsage, t: TFunction): string {
  const what = usage.kind === 'startup' ? t('scripts.usage.startup') : usage.widgetName || usage.screenName || ''
  const where =
    usage.kind === 'widget' && usage.screenName
      ? ` (${usage.screenName})`
      : usage.kind === 'screen'
        ? ` (${t('scripts.usage.screen')})`
        : ''
  const call = usage.function ? ` → ${usage.function}()` : ''
  return `${what}${where}${call}`
}
export const INLINE_CODE_CLASS_NAME = 'rounded bg-muted px-1 text-foreground font-mono'

/** Code kept inside the widget config instead of a project code asset. */
export interface InlineCodeValue {
  name: string
  source: string
}
