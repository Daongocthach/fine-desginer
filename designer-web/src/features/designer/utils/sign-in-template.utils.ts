import type { TFunction } from 'i18next'
import type { WidgetConfig } from '@/features/widgets/types'
import type { LayoutTemplateTheme } from '../constants/layout-templates.constants'
import type { TemplateNode, TemplateNodeAction } from './template-nodes.utils'

export const SIGN_IN_FORM_WIDTH = 400
export const SIGN_IN_FORM_HEIGHT = 310

function node(
  type: string,
  name: string,
  rect: { x: number; y: number; width: number; height: number },
  config: WidgetConfig,
  children?: TemplateNode[],
  actions?: TemplateNodeAction[],
): TemplateNode {
  return {
    type,
    name,
    ...rect,
    config,
    ...(children ? { children } : {}),
    ...(actions ? { actions } : {}),
  }
}

/** Ready-made Sign-in form template with auth fields, login action, and auth message. */
export function buildSignInForm(
  t: TFunction,
  size: { width: number; height: number },
  theme: LayoutTemplateTheme = 'light',
): TemplateNode {
  const isDark = theme === 'dark'
  const cardWidth = Math.min(SIGN_IN_FORM_WIDTH, size.width)
  const cardHeight = Math.min(SIGN_IN_FORM_HEIGHT, size.height)
  const paddingX = 24
  const contentWidth = Math.max(120, cardWidth - paddingX * 2)

  const colors = isDark
    ? {
        cardBg: '#0d1620',
        cardBorder: '#1e293b',
        title: '#ffffff',
        subtitle: '#94a3b8',
        btnBg: '#2185ed',
        btnText: '#ffffff',
        error: '#f87171',
      }
    : {
        cardBg: '#ffffff',
        cardBorder: '#dbe3ef',
        title: '#0f172a',
        subtitle: '#64748b',
        btnBg: '#2185ed',
        btnText: '#ffffff',
        error: '#ef4444',
      }

  const children: TemplateNode[] = [
    node(
      'TEXT',
      'Sign-in title',
      { x: paddingX, y: 20, width: contentWidth, height: 30 },
      {
        text: t('designer.templates.signInForm.title'),
        fontSize: 20,
        fontWeight: 700,
        align: 'center',
        verticalAlign: 'middle',
        color: colors.title,
      },
    ),
    node(
      'TEXT',
      'Sign-in subtitle',
      { x: paddingX, y: 50, width: contentWidth, height: 20 },
      {
        text: t('designer.templates.signInForm.subtitle'),
        fontSize: 12,
        align: 'center',
        verticalAlign: 'middle',
        color: colors.subtitle,
      },
    ),
    node(
      'INPUT',
      'Employee code input',
      { x: paddingX, y: 76, width: contentWidth, height: 56 },
      {
        authField: 'employeeCode',
        label: t('designer.templates.signInForm.employeeCode'),
        placeholder: t('designer.templates.signInForm.employeeCodePlaceholder'),
      },
    ),
    node(
      'INPUT',
      'Password input',
      { x: paddingX, y: 138, width: contentWidth, height: 56 },
      {
        authField: 'password',
        label: t('designer.templates.signInForm.password'),
        placeholder: t('designer.templates.signInForm.passwordPlaceholder'),
      },
    ),
    node(
      'TEXT',
      'Auth message',
      { x: paddingX, y: 200, width: contentWidth, height: 24 },
      {
        textSource: 'authMessage',
        fontSize: 12,
        color: colors.error,
        align: 'center',
        verticalAlign: 'middle',
      },
    ),
    node(
      'BUTTON',
      'Sign in button',
      { x: paddingX, y: 232, width: contentWidth, height: 42 },
      {
        text: t('designer.templates.signInForm.signIn'),
        variant: 'primary',
        background: colors.btnBg,
        textColor: colors.btnText,
        fontSize: 14,
        fontWeight: 600,
        radius: 6,
      },
      undefined,
      [{ event: 'CLICK', action: 'LOGIN', target: null, config: {} }],
    ),
  ]

  return node(
    'PANEL',
    'Sign-in form',
    { x: 0, y: 0, width: cardWidth, height: cardHeight },
    {
      background: colors.cardBg,
      borderColor: colors.cardBorder,
      borderWidth: 1,
      radius: 12,
      shadowSize: 'md',
    },
    children,
  )
}
