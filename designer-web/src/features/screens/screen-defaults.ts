export const RESOLUTION_OPTIONS = [
  { label: '1920 x 1080 (Full HD)', width: 1920, height: 1080 },
  { label: '1366 x 768 (HD+)', width: 1366, height: 768 },
  { label: '1280 x 720 (HD)', width: 1280, height: 720 },
  { label: '2560 x 1440 (2K QHD)', width: 2560, height: 1440 },
  { label: '3840 x 2160 (4K UHD)', width: 3840, height: 2160 },
  { label: '1024 x 768 (XGA)', width: 1024, height: 768 },
  { label: '800 x 600 (SVGA)', width: 800, height: 600 },
]

export const FOLDER_OPTIONS = ['Main', 'Settings', 'Popups', 'System']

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
