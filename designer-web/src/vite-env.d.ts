/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Recipient of "Settings > Send feedback" emails. Optional. */
  readonly VITE_SUPPORT_EMAIL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
