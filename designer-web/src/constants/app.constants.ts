import { version } from '../../package.json'

export const APP_NAME = 'FINE Designer'

/** Version of this frontend build, from package.json. */
export const APP_VERSION = version

const configuredSupportEmail = import.meta.env.VITE_SUPPORT_EMAIL?.trim() ?? ''

/** Recipient of feedback emails (`VITE_SUPPORT_EMAIL`). Empty when it is not configured or not an email address. */
export const SUPPORT_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(configuredSupportEmail) ? configuredSupportEmail : ''
