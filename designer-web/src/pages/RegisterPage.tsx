import { useTranslation } from 'react-i18next'
import { Sun, Moon } from 'lucide-react'
import RegisterForm from '../features/auth/components/RegisterForm'
import FineLogo from '../components/common/FineLogo'
import LanguageSwitcher from '../components/common/LanguageSwitcher'
import { Button } from '@/components/ui/button'
import { useTheme } from '../hooks/use-theme'
import '../styles/login.css'

export default function RegisterPage() {
  const { t } = useTranslation()
  const { resolvedTheme, toggleTheme } = useTheme()
  const isDark = resolvedTheme === 'dark'

  return (
    <div className="login-screen">
      {/* Top right controls: Language switcher and theme toggle */}
      <div className="absolute top-[max(1rem,calc(0.75rem+env(safe-area-inset-top,0px)))] right-4 sm:top-5 sm:right-6 flex items-center gap-2 z-10">
        <LanguageSwitcher className="h-9 px-2.5 rounded-md" />
        <Button
          variant="ghost"
          size="icon"
          onClick={toggleTheme}
          aria-label={isDark ? t('common.themeLight') : t('common.themeDark')}
          title={isDark ? t('common.themeLight') : t('common.themeDark')}
          className="h-9 w-9 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/80"
        >
          {isDark ? <Sun size={18} strokeWidth={1.75} /> : <Moon size={18} strokeWidth={1.75} />}
        </Button>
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
            <span>{t('auth.signUpTitle')}</span>
          </div>

          <RegisterForm />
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
