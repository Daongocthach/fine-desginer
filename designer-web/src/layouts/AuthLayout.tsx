import type { CSSProperties, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { FineLogo } from '@/common/components/FineLogo'
import { HeaderControls } from '@/common/components/HeaderControls'
import { APP_VERSION } from '@/constants/app.constants'
import { useComfortableControls } from '@/hooks/useComfortableControls'

interface AuthLayoutProps {
  /** Card title, e.g. "Sign in". */
  title: string
  /** Muted line under the title. */
  subtitle?: string
  children: ReactNode
  /** Content below the card (health panel, etc.). */
  below?: ReactNode
}

/** Engineering grid behind the card: fine 16px lines, a stronger 80px major grid, fading out towards the edges. */
const GRID_BACKGROUND: CSSProperties = {
  backgroundImage: [
    'radial-gradient(ellipse at 50% 42%, transparent 0%, var(--page) 72%)',
    'linear-gradient(color-mix(in srgb, var(--border) 70%, transparent) 1px, transparent 1px)',
    'linear-gradient(90deg, color-mix(in srgb, var(--border) 70%, transparent) 1px, transparent 1px)',
    'linear-gradient(color-mix(in srgb, var(--border) 35%, transparent) 1px, transparent 1px)',
    'linear-gradient(90deg, color-mix(in srgb, var(--border) 35%, transparent) 1px, transparent 1px)',
  ].join(', '),
  backgroundSize: '100% 100%, 80px 80px, 80px 80px, 16px 16px, 16px 16px',
  backgroundPosition: 'center',
}

/** Shell of the sign-in and registration pages (Stitch "Đăng nhập - Fine Designer"). */
export function AuthLayout({ title, subtitle, children, below }: AuthLayoutProps) {
  const { t } = useTranslation()
  useComfortableControls()

  return (
    <div
      className="relative flex min-h-dvh w-full flex-col items-center justify-center bg-page px-4 py-10 text-foreground"
      style={GRID_BACKGROUND}
    >
      <div className="absolute right-4 top-[max(1rem,env(safe-area-inset-top,0px))] z-10 flex items-center gap-2 sm:right-6 sm:top-5">
        <HeaderControls />
      </div>

      <main className="w-full max-w-[400px]">
        <section className="rounded-xl border border-border bg-card p-8 text-card-foreground shadow-[0_1px_2px_rgb(28_25_23/0.04)]">
          <header className="flex items-center gap-3">
            <FineLogo size={48} />
            <span className="text-2xl font-semibold tracking-tight">FineDesign</span>
          </header>
          <div className="mb-6 mt-5">
            <h1 className="text-xl font-semibold leading-snug tracking-tight">{title}</h1>
            {subtitle && <p className="mt-1 text-pj-body text-muted-foreground">{subtitle}</p>}
          </div>
          {children}
        </section>

        {below}

        <footer className="mt-4 space-y-1 text-center text-xs leading-relaxed text-muted-foreground select-none">
          <p>
            {t('auth.forgotPassword')} <span className="font-medium text-primary">{t('auth.contactAdmin')}</span>
          </p>
          <p>FineDesign v{APP_VERSION}</p>
        </footer>
      </main>
    </div>
  )
}
