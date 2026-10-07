export interface PresetImage {
  id: string
  name: string
  url: string
}

export const PRESET_IMAGES: readonly PresetImage[] = [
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
