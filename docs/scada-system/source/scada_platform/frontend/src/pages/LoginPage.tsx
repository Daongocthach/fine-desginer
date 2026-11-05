import { FormEvent, useState } from 'react';
import { LockKeyhole, ShieldCheck } from 'lucide-react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

export function LoginPage() {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const rememberedUsername = localStorage.getItem('finepro_scada_remembered_username') ?? '';
  const [username, setUsername] = useState(rememberedUsername);
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(Boolean(rememberedUsername));
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const from = typeof location.state === 'object' && location.state && 'from' in location.state
    ? String(location.state.from)
    : '/';

  if (user) return <Navigate to={from} replace/>;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setIsSubmitting(true);
    try {
      await login(username, password, rememberMe);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setIsSubmitting(false);
    }
  }

  return <main className="login-page">
    <section className="login-panel">
      <div className="login-brand">
        <img src="/images/logo.png" alt="FINEPRO company logo"/>
      </div>
      <div className="login-heading">
        <span className="eyebrow">SECURE OPERATOR ACCESS</span>
        <h1>Sign in to SCADA</h1>
        <p>Authenticated access for plant, workshop, and project-level monitoring.</p>
      </div>
      <form onSubmit={handleSubmit} className="login-form">
        <label>
          <span>Username</span>
          <input value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" autoFocus={!rememberedUsername}/>
        </label>
        <label>
          <span>Password</span>
          <input value={password} onChange={(event) => setPassword(event.target.value)} type="password" autoComplete="current-password" autoFocus={Boolean(rememberedUsername)}/>
        </label>
        <label className="remember-option">
          <input type="checkbox" checked={rememberMe} onChange={(event) => setRememberMe(event.target.checked)}/>
          <span>Keep me signed in on this device</span>
        </label>
        {error && <div className="login-error"><LockKeyhole size={16}/>{error}</div>}
        <button type="submit" disabled={isSubmitting || !username || !password}>
          <ShieldCheck size={18}/>
          {isSubmitting ? 'Authenticating...' : 'Sign In'}
        </button>
      </form>
    </section>
  </main>;
}
