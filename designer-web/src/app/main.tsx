import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@/i18n/config'
// Bundled font: plants often run without Internet access.
import '@fontsource-variable/inter'
import '@fontsource-variable/jetbrains-mono'
import '@/styles/fonts.css'
import '@/styles/globals.css'
import '@/styles/designer.css'
import { App } from './App'

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('Missing #root element')

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
