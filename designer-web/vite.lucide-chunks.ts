import { readdirSync, readFileSync } from 'node:fs'
import path from 'path'

const ICON_DIR = '/lucide-react/dist/esm/icons/'

/** Icon file of every name lucide-react exports (names, `…Icon` and `Lucide…` aliases), from its ESM barrel. */
function iconFilesByName(root: string): Map<string, string> {
  const barrel = readFileSync(path.join(root, 'node_modules/lucide-react/dist/esm/lucide-react.js'), 'utf8')
  const files = new Map<string, string>()
  for (const match of barrel.matchAll(/export \{([^}]+)\} from '\.\/icons\/([^']+)';/g))
    for (const name of match[1].matchAll(/as (\w+)/g)) files.set(name[1], match[2])
  return files
}

/** Icon files the source imports by name from `lucide-react` (bundled where they are used). */
function staticIconFiles(root: string): Set<string> {
  const byName = iconFilesByName(root)
  const used = new Set<string>()
  const walk = (directory: string) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name)
      if (entry.isDirectory()) walk(file)
      else if (/\.tsx?$/.test(entry.name))
        for (const match of readFileSync(file, 'utf8').matchAll(
          /import\s+(?:type\s+)?\{([^}]+)\}\s+from\s+'lucide-react'/g,
        ))
          for (const name of match[1].split(',')) {
            const icon = byName.get(name.trim().split(/\s+as\s+/)[0])
            if (icon) used.add(icon)
          }
    }
  }
  walk(path.join(root, 'src'))
  return used
}

/**
 * `manualChunks` for lucide icons loaded by name (`DynamicIcon`): lucide makes
 * one chunk per icon (~1600 files under 1 kB), so a page of icons fires
 * hundreds of requests, which Cloudflare tunnels answer with 429. Those icons
 * are grouped by first letter instead; icons the source imports directly stay
 * in the chunks that use them, so the app does not load the groups at startup.
 */
export function lucideIconChunks(root: string) {
  const bundled = staticIconFiles(root)
  return (id: string): string | undefined => {
    // Code the icon groups share with the app gets its own chunks; otherwise
    // Rollup moves it into the first group and every page would load that group.
    if (/\/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react'
    if (id.includes('/lucide-react/dist/esm/') && !id.includes(ICON_DIR)) return 'lucide-core'
    const at = id.indexOf(ICON_DIR)
    if (at < 0) return undefined
    const file = id.slice(at + ICON_DIR.length)
    if (file === 'index.js' || bundled.has(file)) return undefined
    return `lucide-icons-${/^[a-z]/.test(file) ? file[0] : 'other'}`
  }
}
