export interface ResolutionOption {
  label: string
  width: number
  height: number
  category?: 'desktop' | 'tablet' | 'mobile'
}

export const RESOLUTION_OPTIONS: ResolutionOption[] = [
  // Desktop / Monitor
  { label: '1920 × 1080 (Full HD)', width: 1920, height: 1080, category: 'desktop' },
  { label: '1366 × 768 (HD+)', width: 1366, height: 768, category: 'desktop' },
  { label: '1280 × 720 (HD)', width: 1280, height: 720, category: 'desktop' },
  { label: '2560 × 1440 (2K QHD)', width: 2560, height: 1440, category: 'desktop' },
  { label: '3840 × 2160 (4K UHD)', width: 3840, height: 2160, category: 'desktop' },

  // Tablet
  { label: '1024 × 768 (Tablet Landscape)', width: 1024, height: 768, category: 'tablet' },
  { label: '768 × 1024 (Tablet Portrait)', width: 768, height: 1024, category: 'tablet' },
  { label: '1280 × 800 (Tablet 10")', width: 1280, height: 800, category: 'tablet' },

  // Mobile
  { label: '390 × 844 (Mobile iPhone)', width: 390, height: 844, category: 'mobile' },
  { label: '412 × 915 (Mobile Android)', width: 412, height: 915, category: 'mobile' },
  { label: '844 × 390 (Mobile Landscape)', width: 844, height: 390, category: 'mobile' },
]

export function formatScreenDate(dateString?: string): { date: string; time: string } {
  if (!dateString) return { date: '—', time: '' }
  try {
    const d = new Date(dateString)
    if (isNaN(d.getTime())) return { date: '—', time: '' }

    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    const month = months[d.getMonth()]
    const day = String(d.getDate()).padStart(2, '0')
    const year = d.getFullYear()

    let hours = d.getHours()
    const minutes = String(d.getMinutes()).padStart(2, '0')
    const ampm = hours >= 12 ? 'PM' : 'AM'
    hours = hours % 12
    hours = hours ? hours : 12
    const strHours = String(hours).padStart(2, '0')

    return {
      date: `${month} ${day}, ${year}`,
      time: `${strHours}:${minutes} ${ampm}`,
    }
  } catch {
    return { date: '—', time: '' }
  }
}
