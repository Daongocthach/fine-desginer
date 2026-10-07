export interface PresetImage {
  id: string
  name: string
  url: string
}

export const PRESET_IMAGES: readonly PresetImage[] = [
  {
    id: 'finepro-automation-light',
    name: 'FinePro Automation (Light)',
    url: '/images/finepro-automation-logo-light.png',
  },
  {
    id: 'finepro-automation-dark',
    name: 'FinePro Automation (Dark)',
    url: '/images/finepro-automation-logo-dark.png',
  },
  {
    id: 'finepro-logo',
    name: 'FinePro Logo',
    url: '/images/fine-logo.png',
  },
  {
    id: 'finepro-icon',
    name: 'FinePro Icon (SVG)',
    url: '/icons/fine-logo.svg',
  },
]
