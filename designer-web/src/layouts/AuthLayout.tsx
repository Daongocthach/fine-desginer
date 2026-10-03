import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { FineLogo } from '@/common/components/FineLogo'
import { LanguageSwitcher } from '@/common/components/LanguageSwitcher'
import { ThemeToggleButton } from '@/common/components/ThemeToggleButton'
import '@/styles/login.css'

interface AuthLayoutProps {
  /** Text in the divider above the form, e.g. "Sign in to your account". */
  heading: string
  children: ReactNode
}

/** Shell of the sign-in and registration pages. */
export function AuthLayout({ heading, children }: AuthLayoutProps) {
  const { t } = useTranslation()
  const year = new Date().getFullYear()

  return (
    <div className="login-screen">
      <div className="absolute top-[max(1rem,calc(0.75rem+env(safe-area-inset-top,0px)))] right-4 sm:top-5 sm:right-6 flex items-center gap-2 z-10">
        <LanguageSwitcher className="h-9 px-2.5 rounded-md" />
        <ThemeToggleButton
          iconSize={18}
          iconStrokeWidth={1.75}
          className="h-9 w-9 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/80"
        />
      </div>

      <main className="login-main-wrapper">
        <section className="login-container-card">
          <header className="login-brand-header">
            <FineLogo size={38} />
            <div className="brand-text-col">
              <div className="brand-title">
                <span className="brand-word-fine">Fine</span>
                <span className="brand-word-designer">Designer</span>
              </div>
              <div className="brand-tagline">
                <span>{t('auth.tagline.design')}</span>
                <span className="dot" aria-hidden="true">
                  •
                </span>
                <span>{t('auth.tagline.configure')}</span>
                <span className="dot" aria-hidden="true">
                  •
                </span>
                <span>{t('auth.tagline.visualize')}</span>
              </div>
            </div>
          </header>
          <div className="login-divider">
            <span>{heading}</span>
          </div>
          {children}
        </section>
      </main>

      <footer className="login-page-footer">
        <nav className="footer-links" aria-label={t('auth.footer.support')}>
          <a href="#privacy" className="footer-link">
            {t('auth.footer.privacy')}
          </a>
          <span className="footer-dot" aria-hidden="true">
            •
          </span>
          <a href="#terms" className="footer-link">
            {t('auth.footer.terms')}
          </a>
          <span className="footer-dot" aria-hidden="true">
            •
          </span>
          <a href="#support" className="footer-link">
            {t('auth.footer.support')}
          </a>
        </nav>
        <p className="footer-copyright">{t('auth.footer.copyright', { year })}</p>
      </footer>
    </div>
  )
}
