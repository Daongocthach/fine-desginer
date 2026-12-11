import { describe, expect, it } from 'vitest'
import { screenSchema } from '@/features/screens/schemas'
import { createLanguageSchema } from './language.schema'
import { projectSettingsSchema } from './project-settings.schema'
import { projectSchema } from './project.schema'

const project = { name: '  Furnace W1  ', code: '', description: '', status: 'STOPPED', thumbnailUrl: '' } as const

describe('projectSchema', () => {
  it('trims the name and accepts an empty code (the server generates one)', () => {
    expect(projectSchema.parse(project)).toMatchObject({ name: 'Furnace W1', code: '' })
  })

  it('rejects a blank name and a code with unsupported characters', () => {
    const result = projectSchema.safeParse({ ...project, name: '   ', code: '-bad code' })
    expect(result.success).toBe(false)
    const fields = result.error?.issues.map((issue) => issue.path[0])
    expect(fields).toEqual(expect.arrayContaining(['name', 'code']))
  })
})

describe('projectSettingsSchema', () => {
  const NO_THEME = { fontFamily: '', radius: '', light: {}, dark: {} }

  it('requires whole screen sizes of at least 320 × 240', () => {
    const base = {
      name: 'Line',
      description: '',
      screenWidth: 1920,
      screenHeight: 1080,
      screenTheme: 'light',
      screenBackground: '',
      runtimeFaviconUrl: '',
      runtimeSimulation: false,
      hmiTheme: NO_THEME,
    }
    expect(projectSettingsSchema.safeParse(base).success).toBe(true)
    expect(projectSettingsSchema.safeParse({ ...base, screenWidth: 319 }).success).toBe(false)
    expect(projectSettingsSchema.safeParse({ ...base, screenHeight: 600.5 }).success).toBe(false)
    expect(projectSettingsSchema.safeParse({ ...base, screenWidth: Number.NaN }).success).toBe(false)
  })

  it('accepts only the light and dark screen modes', () => {
    const base = {
      name: 'Line',
      description: '',
      screenWidth: 1920,
      screenHeight: 1080,
      screenBackground: '',
      runtimeFaviconUrl: '',
      runtimeSimulation: false,
      hmiTheme: NO_THEME,
    }
    expect(projectSettingsSchema.safeParse({ ...base, screenTheme: 'dark' }).success).toBe(true)
    expect(projectSettingsSchema.safeParse({ ...base, screenTheme: 'blue' }).success).toBe(false)
  })

  it('caps the widget corner radius at 64 px', () => {
    const base = {
      name: 'Line',
      description: '',
      screenWidth: 1920,
      screenHeight: 1080,
      screenTheme: 'light',
      screenBackground: '',
      runtimeFaviconUrl: '',
      runtimeSimulation: false,
    }
    expect(projectSettingsSchema.safeParse({ ...base, hmiTheme: { ...NO_THEME, radius: '12' } }).success).toBe(true)
    expect(projectSettingsSchema.safeParse({ ...base, hmiTheme: { ...NO_THEME, radius: '65' } }).success).toBe(false)
  })
})

describe('screenSchema', () => {
  it('limits the size to what the server accepts', () => {
    const base = {
      name: 'Main',
      resolutionName: '',
      width: 1920,
      height: 1080,
      description: '',
      background: '#ffffff',
      isStartup: false,
    }
    expect(screenSchema.safeParse(base).success).toBe(true)
    expect(screenSchema.safeParse({ ...base, width: 16385 }).success).toBe(false)
    expect(screenSchema.safeParse({ ...base, name: ' ' }).success).toBe(false)
  })
})

describe('createLanguageSchema', () => {
  const schema = createLanguageSchema(new Set(['vi', 'en']))

  it('accepts a new BCP 47 locale', () => {
    expect(schema.safeParse({ locale: 'pt-BR', displayName: 'Português' }).success).toBe(true)
  })

  it('rejects invalid and already used locales, ignoring case', () => {
    expect(schema.safeParse({ locale: 'not a locale', displayName: 'X' }).success).toBe(false)
    expect(schema.safeParse({ locale: 'EN', displayName: 'English' }).success).toBe(false)
  })
})
