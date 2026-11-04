import { describe, expect, it } from 'vitest'
import i18n from '@/i18n/config'
import { instantiateSymbol } from './symbol.utils'
import { buildLayoutTemplate } from './layout-templates.utils'
import { layoutTemplateSize } from '../constants/layout-templates.constants'
import { SIGN_IN_FORM_HEIGHT, SIGN_IN_FORM_WIDTH } from './sign-in-template.utils'

describe('Sign-in form template', () => {
  it('builds a sign-in card with all required auth controls', () => {
    const size = layoutTemplateSize('signInForm', { width: 1680, height: 945 })
    expect(size).toEqual({ width: SIGN_IN_FORM_WIDTH, height: SIGN_IN_FORM_HEIGHT })

    const { widgets } = buildLayoutTemplate('signInForm', i18n.t, size, 'light')

    // Root is a card/panel
    const root = widgets.find((widget) => !widget.parentWidgetId)!
    expect(root).toBeDefined()
    expect(root.type).toBe('PANEL')
    expect(root.config.radius).toBe(12)

    // Title & subtitle text
    const title = widgets.find((widget) => widget.name === 'Sign-in title')!
    expect(title).toBeDefined()
    expect(title.type).toBe('TEXT')
    expect(title.config.fontSize).toBe(20)
    expect(title.parentWidgetId).toBe(root.id)

    // Inputs with authField employeeCode and password
    const employeeCodeInput = widgets.find(
      (widget) => widget.type === 'INPUT' && widget.config.authField === 'employeeCode',
    )
    expect(employeeCodeInput).toBeDefined()
    expect(employeeCodeInput?.parentWidgetId).toBe(root.id)

    const passwordInput = widgets.find((widget) => widget.type === 'INPUT' && widget.config.authField === 'password')
    expect(passwordInput).toBeDefined()
    expect(passwordInput?.parentWidgetId).toBe(root.id)

    // Auth message text
    const authMessage = widgets.find((widget) => widget.type === 'TEXT' && widget.config.textSource === 'authMessage')
    expect(authMessage).toBeDefined()
    expect(authMessage?.parentWidgetId).toBe(root.id)

    // Button with CLICK LOGIN action
    const loginButton = widgets.find((widget) => widget.type === 'BUTTON')
    expect(loginButton).toBeDefined()
    expect(loginButton?.parentWidgetId).toBe(root.id)
    expect(loginButton?.actions).toHaveLength(1)
    expect(loginButton?.actions?.[0]).toMatchObject({
      event: 'CLICK',
      action: 'LOGIN',
    })
  })

  it('preserves widget actions through instantiateSymbol onto canvas', () => {
    const size = layoutTemplateSize('signInForm', { width: 1024, height: 768 })
    const definition = buildLayoutTemplate('signInForm', i18n.t, size, 'dark')

    const created = instantiateSymbol(definition, { x: 100, y: 150 }, 'screen-test', 10)
    expect(created.length).toBe(definition.widgets.length)

    const button = created.find((widget) => widget.type === 'BUTTON')!
    expect(button).toBeDefined()
    expect(button.actions).toEqual([
      expect.objectContaining({
        event: 'CLICK',
        action: 'LOGIN',
      }),
    ])

    const empCode = created.find((widget) => widget.config?.authField === 'employeeCode')!
    expect(empCode).toBeDefined()
    expect(empCode.type).toBe('INPUT')

    const pwd = created.find((widget) => widget.config?.authField === 'password')!
    expect(pwd).toBeDefined()
    expect(pwd.type).toBe('INPUT')

    const authMsg = created.find((widget) => widget.config?.textSource === 'authMessage')!
    expect(authMsg).toBeDefined()
    expect(authMsg.type).toBe('TEXT')
  })

  it('adjusts colors between light and dark themes', () => {
    const size = { width: 400, height: 310 }
    const light = buildLayoutTemplate('signInForm', i18n.t, size, 'light')
    const dark = buildLayoutTemplate('signInForm', i18n.t, size, 'dark')

    const lightRoot = light.widgets.find((widget) => !widget.parentWidgetId)!
    const darkRoot = dark.widgets.find((widget) => !widget.parentWidgetId)!

    expect(lightRoot.config.background).toBe('#ffffff')
    expect(darkRoot.config.background).toBe('#0d1620')
  })
})
