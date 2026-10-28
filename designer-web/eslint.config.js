import js from '@eslint/js'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import globals from 'globals'
import tseslint from 'typescript-eslint'

// Design system guards (STYLE_GUIDE.md): app UI uses tokens and primitives, not raw values.
const PALETTE =
  'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose'
const UTILITY = 'bg|text|border|ring|outline|divide|from|via|to|fill|stroke|shadow|decoration|caret|placeholder'
const classRule = (pattern, message) => [
  { selector: `Literal[value=/${pattern}/]`, message },
  { selector: `TemplateElement[value.raw=/${pattern}/]`, message },
]
const paletteRules = [
  ...classRule(
    `\\b(${UTILITY})-(${PALETTE})-[0-9]`,
    'Use a design token (foreground, muted-foreground, primary, destructive, success, warning, info, hmi-*) instead of a Tailwind palette colour.',
  ),
  ...classRule(`\\b(${UTILITY})-white\\b`, 'Use a token (background, card, field, *-foreground) instead of white.'),
  ...classRule('-\\[#', 'Use a design token instead of an arbitrary hex colour.'),
]
const typographyRules = [
  ...classRule(
    '\\btext-\\[[0-9.]+(px|rem)\\]',
    'Use the type scale (text-3xs, text-2xs, text-xs, text-sm, ...) instead of an arbitrary size.',
  ),
  ...classRule('\\brounded-\\[', 'Use the radius scale (rounded-md, rounded-lg, ...) instead of an arbitrary radius.'),
  ...classRule('\\bfont-(serif|black|extrabold)\\b', 'Use font-medium, font-semibold or font-bold.'),
]
const rawButtonRule = {
  selector: "JSXOpeningElement[name.name='button']",
  message: 'Use <Button> from @/common/components/ui/button instead of a raw <button>.',
}

// File size guard (AGENTS.md): source files stay under 500 lines; split logic into hooks/utils.
const MAX_LINES_RULE = ['warn', { max: 500, skipBlankLines: true, skipComments: true }]
// Pre-existing oversized files, exempted so `lint --max-warnings=0` stays green.
// Remove an entry once the file is split; never add new ones.
const LEGACY_LONG_FILES = [
  'src/features/database-connections/components/DatabaseConnectionFormDialog.tsx',
  'src/features/datasources/components/modbus/ModbusManagerDialog.tsx',
  'src/features/datasources/components/modbus/ModbusTagRow.tsx',
  'src/features/designer/components/DataBindingPanel.tsx',
  'src/features/designer/components/DesignerAgentPanel.tsx',
  'src/features/designer/components/DesignerCanvas.tsx',
  'src/features/designer/components/DesignerHeader.tsx',
  'src/features/designer/components/DesignerLayersPanel.tsx',
  'src/features/designer/components/DesignerSidebar.tsx',
  'src/features/designer/components/DesignerWorkspace.tsx',
  'src/features/designer/components/IconPickerDialog.tsx',
  'src/features/designer/components/TableGridEditorDialog.tsx',
  'src/features/designer/components/inspector/ChartSeriesListEditor.tsx',
  'src/features/designer/components/inspector/FigmaDesignSections.tsx',
  'src/features/designer/components/inspector/WidgetDesignPanel.tsx',
  'src/features/designer/components/sidebar/ProjectCommunicationTab.tsx',
  'src/features/designer/components/sidebar/ProjectDataTab.tsx',
  'src/features/designer/components/text-template/TextTemplateField.tsx',
  'src/features/designer/utils/auto-layout.utils.ts',
  'src/features/designer/utils/smart-guides.utils.ts',
  'src/features/project-code/components/CodeEditorDialog.tsx',
  'src/features/projects/components/localization/GlossaryPanel.tsx',
  'src/features/widgets/components/ControlWidgets.tsx',
  'src/features/widgets/components/DashboardWidgets.tsx',
  'src/features/widgets/components/DataWidgets.tsx',
  'src/features/widgets/components/LineChartWidget.tsx',
  'src/features/widgets/components/OpcUaDashboardWidget.tsx',
  'src/features/widgets/utils/tag-table.utils.ts',
  'src/pages/ScadaDemoPage.tsx',
]

export default tseslint.config(
  { ignores: ['dist', 'dist-runtime', 'node_modules'] },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      ...tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2022,
      globals: { ...globals.browser, ...globals.node },
    },
    rules: {
      'react-refresh/only-export-components': [
        'error',
        {
          allowConstantExport: true,
          allowExportNames: ['buttonVariants', 'toast'],
        },
      ],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/**/*.test.{ts,tsx}', 'src/test/**'],
    rules: {
      'no-restricted-syntax': ['error', ...paletteRules, ...typographyRules, rawButtonRule],
    },
  },
  {
    // Primitives own the raw elements they wrap.
    files: ['src/common/components/ui/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': ['error', ...paletteRules, ...typographyRules],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    // Tests and static content/translation data are exempt.
    ignores: [
      'src/**/*.test.{ts,tsx}',
      'src/test/**',
      'src/i18n/locales/**',
      'src/features/*/content/**',
      ...LEGACY_LONG_FILES,
    ],
    rules: { 'max-lines': MAX_LINES_RULE },
  },
)
