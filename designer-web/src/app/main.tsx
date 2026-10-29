import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@/i18n/config'
// Bundled font: plants often run without Internet access.
import '@fontsource-variable/inter'
import '@fontsource-variable/jetbrains-mono'
import '@/styles/fonts.css'
import '@/styles/globals.css'
import '@/styles/designer.css'
import { reloadForStaleChunk } from '@/utils/stale-chunk.utils'
import { App } from './App'

// A rebuild replaces hashed chunks; tabs opened earlier reload instead of crashing.
window.addEventListener('vite:preloadError', (event) => {
  if (reloadForStaleChunk()) event.preventDefault()
})

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('Missing #root element')

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
