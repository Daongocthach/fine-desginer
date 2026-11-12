import { version } from '../../package.json'

export const APP_NAME = 'FineDesign'

/** Version of this frontend build, from package.json. */
export const APP_VERSION = version

/** When this frontend was built (ISO string); empty outside a Vite build that defines it. */
export const APP_BUILD_DATE = typeof __APP_BUILD_DATE__ === 'string' ? __APP_BUILD_DATE__ : ''

const configuredSupportEmail = import.meta.env.VITE_SUPPORT_EMAIL?.trim() ?? ''

/** Recipient of feedback emails (`VITE_SUPPORT_EMAIL`). Empty when it is not configured or not an email address. */
export const SUPPORT_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(configuredSupportEmail) ? configuredSupportEmail : ''
