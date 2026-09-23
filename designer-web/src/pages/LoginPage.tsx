import { useTranslation } from 'react-i18next'
import { Sun, Moon } from 'lucide-react'
import LoginForm from '../features/auth/components/LoginForm'
import FineLogo from '../components/common/FineLogo'
import LanguageSwitcher from '../components/common/LanguageSwitcher'
import { useTheme } from '../hooks/use-theme'
import '../styles/login.css'

export default function LoginPage() {
  const { t } = useTranslation()
  const { resolvedTheme, toggleTheme } = useTheme()
  const isDark = resolvedTheme === 'dark'

  return (
    <div className="login-screen">
      {/* Top right controls: Language switcher and theme toggle */}
      <div className="absolute top-4 right-4 flex items-center gap-2 z-10">
        <LanguageSwitcher />
        <button
          className="login-theme-toggle static"
          type="button"
          onClick={toggleTheme}
          aria-label={isDark ? t('common.themeLight') : t('common.themeDark')}
          title={isDark ? t('common.themeLight') : t('common.themeDark')}
        >
          {isDark ? <Sun size={17} strokeWidth={1.75} /> : <Moon size={17} strokeWidth={1.75} />}
        </button>
      </div>

      {/* Main card area */}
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
                <span>Design</span>
                <span className="dot">•</span>
                <span>Configure</span>
                <span className="dot">•</span>
                <span>Visualize</span>
              </div>
            </div>
          </header>

          <div className="login-divider">
            <span>{t('auth.signInTitle')}</span>
          </div>

          <LoginForm />
        </section>
      </main>

      {/* Page footer */}
      <footer className="login-page-footer">
        <span className="footer-copyright">© 2026 Fine Designer. All rights reserved.</span>
        <div className="footer-links">
          <a href="#privacy">Privacy</a>
          <a href="#terms">Terms</a>
          <a href="#support">Support</a>
        </div>
      </footer>
    </div>
  )
}
