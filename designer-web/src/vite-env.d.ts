/// <reference types="vite/client" />

/** ISO timestamp of the build, injected by `define` in vite.config.ts. */
declare const __APP_BUILD_DATE__: string

interface ImportMetaEnv {
  /** Recipient of "Settings > Send feedback" emails. Optional. */
  readonly VITE_SUPPORT_EMAIL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
