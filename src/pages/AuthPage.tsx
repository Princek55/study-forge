import { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BrainCircuit,
  CheckCircle2,
  Cloud,
  Eye,
  EyeOff,
  Flame,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  User,
  Monitor,
} from 'lucide-react';
import {
  clearRuntimeSupabaseConfig,
  getAuthRedirectUrl,
  getRememberMePreference,
  getSupabaseClient,
  getSupabasePublicConfig,
  saveRuntimeSupabaseConfig,
  setRememberMePreference,
  startOAuthSignIn,
  type OAuthProviderId,
} from '@/services/supabaseClient';

type AuthMode = 'login' | 'register' | 'forgot' | 'verify_pending';

interface AuthPageProps {
  onConfigChanged?: () => void;
}

const HIGHLIGHTS = [
  {
    icon: Layers,
    title: 'Offline-first SQLite + cloud sync',
    description: 'Study seamlessly without internet; changes merge automatically across devices.',
  },
  {
    icon: Sparkles,
    title: 'Smart focus & spaced repetition',
    description: 'Pomodoro timers, 45 Hz focus audio, and adaptive revision scheduling.',
  },
  {
    icon: BrainCircuit,
    title: 'AI tutor & active recall quizzes',
    description: 'Turn your syllabus and notes into targeted quizzes and exam prep plans.',
  },
];

function GoogleIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg className="h-4 w-4 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2z" />
    </svg>
  );
}

export function AuthPage({ onConfigChanged }: AuthPageProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState<boolean>(() => getRememberMePreference());
  const [loading, setLoading] = useState(false);
  const [oauthProvider, setOauthProvider] = useState<OAuthProviderId | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);

  const publicConfig = getSupabasePublicConfig();
  const [showSetup, setShowSetup] = useState(publicConfig.source === 'unconfigured');
  const [setupUrl, setSetupUrl] = useState(publicConfig.url);
  const [setupAnonKey, setSetupAnonKey] = useState(publicConfig.anonKey);

  const isBusy = loading || oauthProvider !== null;

  const resetMessages = () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setUnverifiedEmail(null);
  };

  const switchMode = (next: AuthMode) => {
    resetMessages();
    setMode(next);
  };

  const handleSaveSetup = (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    try {
      saveRuntimeSupabaseConfig(setupUrl, setupAnonKey);
      setShowSetup(false);
      setInfoMsg('Supabase connection configured. You can now sign in or create an account.');
      onConfigChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save Supabase configuration');
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();

    const client = getSupabaseClient();
    if (!client) {
      setShowSetup(true);
      setErrorMsg('Please configure your Supabase Project URL and Anon Key first.');
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setErrorMsg('Please enter both your email and password.');
      return;
    }

    setLoading(true);
    try {
      setRememberMePreference(rememberMe);
      const { error } = await client.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (error) {
        if (error.message.toLowerCase().includes('email not confirmed')) {
          setUnverifiedEmail(cleanEmail);
          setMode('verify_pending');
          setInfoMsg(
            'Your email is not verified yet. Please check your inbox or resend the verification link.'
          );
        } else {
          setErrorMsg(error.message);
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();

    const client = getSupabaseClient();
    if (!client) {
      setShowSetup(true);
      setErrorMsg('Please configure your Supabase Project URL and Anon Key first.');
      return;
    }

    const cleanName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (cleanName.length < 2) {
      setErrorMsg('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!cleanEmail.includes('@')) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setErrorMsg('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      setRememberMePreference(rememberMe);
      const { data, error } = await client.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          emailRedirectTo: getAuthRedirectUrl(),
          data: {
            full_name: cleanName,
          },
        },
      });

      if (error) {
        setErrorMsg(error.message);
        return;
      }

      if (data.user && !data.session) {
        setUnverifiedEmail(cleanEmail);
        setMode('verify_pending');
        setInfoMsg(
          'Account created! We sent a verification link to your email. Verify your address to unlock cloud sync.'
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();

    const client = getSupabaseClient();
    if (!client) {
      setShowSetup(true);
      setErrorMsg('Please configure your Supabase Project URL and Anon Key first.');
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail.includes('@')) {
      setErrorMsg('Enter the email address associated with your account.');
      return;
    }

    setLoading(true);
    try {
      const { error } = await client.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: getAuthRedirectUrl(),
      });
      if (error) {
        setErrorMsg(error.message);
        return;
      }
      setInfoMsg(
        `Password reset instructions have been sent to ${cleanEmail}. Open the link in your email to set a new password.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to send reset email');
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    const client = getSupabaseClient();
    const targetEmail = unverifiedEmail ?? email.trim().toLowerCase();
    if (!client || !targetEmail) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const { error } = await client.auth.resend({
        type: 'signup',
        email: targetEmail,
        options: { emailRedirectTo: getAuthRedirectUrl() },
      });
      if (error) {
        setErrorMsg(error.message);
      } else {
        setInfoMsg(`Verification link re-sent to ${targetEmail}.`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not resend verification email');
    } finally {
      setLoading(false);
    }
  };

  const handleOAuthSignIn = async (provider: OAuthProviderId) => {
    resetMessages();
    const client = getSupabaseClient();
    if (!client) {
      setShowSetup(true);
      setErrorMsg('Please configure your Supabase Project URL and Anon Key first.');
      return;
    }

    const label = provider === 'github' ? 'GitHub' : 'Google';
    setOauthProvider(provider);
    try {
      setRememberMePreference(rememberMe);
      const { openedExternally } = await startOAuthSignIn(provider);
      if (openedExternally) {
        setInfoMsg(
          `Complete ${label} sign-in in your browser. You will be returned to STUDYFORGE automatically.`
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : `${label} sign-in failed`);
    } finally {
      setOauthProvider(null);
    }
  };

  const inputClass =
    'min-h-[42px] w-full rounded-xl border border-[#242B3E] bg-[#0B0E16] py-2.5 pr-3.5 pl-10 text-sm text-white placeholder:text-[#5C657D] transition focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/20 focus:outline-none sm:text-xs';

  return (
    <div className="relative h-dvh w-screen overflow-y-auto bg-[#090B11] text-[#E6E8F0]">
      {/* Ambient lighting + subtle grid */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="absolute inset-0 opacity-[0.035]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #94A3B8 1px, transparent 1px), linear-gradient(to bottom, #94A3B8 1px, transparent 1px)',
            backgroundSize: '40px 40px',
          }}
        />
        <div className="absolute -top-40 -left-24 h-[28rem] w-[28rem] rounded-full bg-[#7C5CFC]/20 blur-[130px]" />
        <div className="absolute -right-24 -bottom-40 h-[26rem] w-[26rem] rounded-full bg-[#3B82F6]/15 blur-[130px]" />
      </div>

      <div className="relative z-10 mx-auto flex min-h-full w-full max-w-5xl items-center justify-center px-4 pt-[calc(1.25rem+env(safe-area-inset-top))] pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:px-6 lg:px-8">
        <div className="grid w-full items-stretch gap-6 lg:grid-cols-[1.08fr_0.92fr] lg:gap-8">
          {/* Desktop Brand / Value Panel */}
          <section className="hidden flex-col justify-between rounded-3xl border border-[#1E2436] bg-gradient-to-br from-[#121625]/95 via-[#0E121E]/90 to-[#0C101B]/95 p-8 shadow-2xl lg:flex">
            <div>
              <div className="inline-flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#8B5CF6]/40 bg-gradient-to-br from-[#8B5CF6]/25 to-[#3B82F6]/15 text-[#C4B5FD] shadow-lg shadow-[#7C5CFC]/15">
                  <Flame className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-base font-bold tracking-[0.18em] text-white">STUDYFORGE</div>
                  <div className="text-[11px] font-medium text-[#8C95AD]">AI Personal Study OS</div>
                </div>
              </div>

              <h1 className="mt-10 text-3xl leading-[1.15] font-bold tracking-tight text-white">
                Deep focus, smarter revisions, synced everywhere.
              </h1>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-[#94A0B8]">
                Plan your syllabus, run distraction-free study sessions, and keep your entire
                workspace updated in real time between Windows and Android.
              </p>

              <div className="mt-8 space-y-3">
                {HIGHLIGHTS.map(({ icon: Icon, title, description }) => (
                  <div
                    key={title}
                    className="flex items-start gap-3.5 rounded-2xl border border-[#1F263A] bg-[#131826]/70 p-3.5"
                  >
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#7C5CFC]/25 bg-[#7C5CFC]/12 text-[#A78BFA]">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white">{title}</div>
                      <div className="mt-0.5 text-[11px] leading-relaxed text-[#8490A8]">
                        {description}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-2 border-t border-[#1B2234] pt-5 text-[11px] text-[#8490A8]">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#232B42] bg-[#121725] px-2.5 py-1">
                <Monitor className="h-3 w-3 text-[#A78BFA]" />
                Windows Desktop
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#232B42] bg-[#121725] px-2.5 py-1">
                <Smartphone className="h-3 w-3 text-[#60A5FA]" />
                Android Mobile
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#232B42] bg-[#121725] px-2.5 py-1">
                <ShieldCheck className="h-3 w-3 text-emerald-400" />
                RLS Encrypted
              </span>
            </div>
          </section>

          {/* Auth Card Column */}
          <section className="mx-auto flex w-full max-w-md flex-col justify-center lg:max-w-none">
            {/* Compact Mobile / Tablet Brand Header */}
            <div className="mb-5 flex flex-col items-center text-center lg:hidden">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#8B5CF6]/40 bg-gradient-to-br from-[#8B5CF6]/25 to-[#3B82F6]/15 text-[#C4B5FD] shadow-lg shadow-[#7C5CFC]/20">
                <Flame className="h-6 w-6" />
              </div>
              <h1 className="mt-3 text-lg font-bold tracking-[0.18em] text-white">STUDYFORGE</h1>
              <p className="mt-1 text-xs text-[#8C95AD]">
                Synced across Windows &amp; Android
              </p>
            </div>

            <div className="rounded-3xl border border-[#232A3E] bg-[#111522]/95 p-5 shadow-2xl shadow-black/40 backdrop-blur-xl sm:p-7">
              {/* Top Connection Status Bar */}
              <div className="mb-5 flex items-center justify-between gap-2 border-b border-[#1D2336] pb-3.5">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                      publicConfig.source !== 'unconfigured'
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                        : 'border-amber-500/30 bg-amber-500/10 text-amber-400'
                    }`}
                  >
                    <Cloud className="h-3.5 w-3.5" />
                  </span>
                  <span className="truncate text-[11px] font-medium text-[#A2ACC3]">
                    {publicConfig.source !== 'unconfigured'
                      ? 'Cloud Sync Ready'
                      : 'Supabase Setup Required'}
                  </span>
                </div>

                {publicConfig.source !== 'env' && (
                  <button
                    type="button"
                    onClick={() => setShowSetup((v) => !v)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#262E44] bg-[#161B2B] px-2.5 py-1 text-[11px] font-medium text-[#B3BCD3] transition hover:border-[#8B5CF6]/50 hover:text-white"
                  >
                    <Settings2 className="h-3 w-3" />
                    {showSetup ? 'Done' : 'Configure'}
                  </button>
                )}
              </div>

              {/* Alerts */}
              {errorMsg && (
                <div
                  role="alert"
                  className="mb-4 flex items-start gap-2.5 rounded-2xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-rose-200"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {infoMsg && (
                <div
                  role="status"
                  className="mb-4 flex items-start gap-2.5 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-emerald-200"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  <span>{infoMsg}</span>
                </div>
              )}

              {showSetup ? (
                <form onSubmit={handleSaveSetup} className="space-y-4">
                  <div>
                    <h2 className="text-base font-semibold text-white">Connect Supabase</h2>
                    <p className="mt-1 text-xs leading-relaxed text-[#8C95AD]">
                      Enter your public Project URL and Anon / Publishable Key. Never paste a{' '}
                      <span className="font-mono text-[#C4B5FD]">service_role</span> key here.
                    </p>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#A6B0C6]">
                      Project URL
                    </label>
                    <input
                      type="url"
                      required
                      value={setupUrl}
                      onChange={(e) => setSetupUrl(e.target.value)}
                      placeholder="https://your-project.supabase.co"
                      className="min-h-[42px] w-full rounded-xl border border-[#242B3E] bg-[#0B0E16] px-3.5 py-2.5 text-xs text-white placeholder:text-[#5C657D] focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/20 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#A6B0C6]">
                      Anon / Publishable Key
                    </label>
                    <input
                      type="password"
                      required
                      value={setupAnonKey}
                      onChange={(e) => setSetupAnonKey(e.target.value)}
                      placeholder="eyJhbGciOi..."
                      className="min-h-[42px] w-full rounded-xl border border-[#242B3E] bg-[#0B0E16] px-3.5 py-2.5 text-xs text-white placeholder:text-[#5C657D] focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/20 focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    {publicConfig.source === 'runtime' && (
                      <button
                        type="button"
                        onClick={() => {
                          clearRuntimeSupabaseConfig();
                          setSetupUrl('');
                          setSetupAnonKey('');
                          onConfigChanged?.();
                        }}
                        className="rounded-xl border border-[#2B3348] px-3.5 py-2.5 text-xs font-medium text-[#9BA4BA] transition hover:text-white"
                      >
                        Clear
                      </button>
                    )}
                    <button
                      type="submit"
                      className="ml-auto min-h-[42px] rounded-xl bg-gradient-to-r from-[#7C5CFC] to-[#3B82F6] px-5 py-2.5 text-xs font-semibold text-white shadow-lg shadow-[#7C5CFC]/20 transition hover:brightness-110"
                    >
                      Save Connection
                    </button>
                  </div>
                </form>
              ) : mode === 'verify_pending' ? (
                <div className="space-y-4 py-2 text-center">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#3B82F6]/35 bg-[#3B82F6]/12 text-[#60A5FA]">
                    <Mail className="h-6 w-6" />
                  </div>
                  <div>
                    <h2 className="text-lg font-semibold text-white">Verify your email</h2>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#8C95AD]">
                      We sent a confirmation link to{' '}
                      <span className="font-semibold text-white">{unverifiedEmail ?? email}</span>.
                      Open the link to activate cloud sync, then sign in.
                    </p>
                  </div>
                  <div className="flex flex-col gap-2.5 pt-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={handleResendVerification}
                      className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#2B3348] bg-[#161B2B] py-2.5 text-xs font-medium text-white transition hover:border-[#8B5CF6]/60 disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                      Resend Verification Email
                    </button>
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className="min-h-[44px] w-full rounded-xl bg-gradient-to-r from-[#7C5CFC] to-[#3B82F6] py-2.5 text-xs font-semibold text-white transition hover:brightness-110"
                    >
                      Back to Sign In
                    </button>
                  </div>
                </div>
              ) : mode === 'forgot' ? (
                <form onSubmit={handleForgotPassword} className="space-y-4">
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8C95AD] transition hover:text-white"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" /> Back to Sign In
                  </button>
                  <div>
                    <h2 className="text-lg font-semibold text-white">Reset your password</h2>
                    <p className="mt-1 text-xs leading-relaxed text-[#8C95AD]">
                      Enter your account email and we will send a secure recovery link.
                    </p>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#A6B0C6]">
                      Email Address
                    </label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6B748C]" />
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className={inputClass}
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={isBusy}
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#7C5CFC] to-[#3B82F6] py-2.5 text-xs font-semibold text-white shadow-lg shadow-[#7C5CFC]/20 transition hover:brightness-110 disabled:opacity-50"
                  >
                    {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                    {loading ? 'Sending Reset Link...' : 'Send Reset Link'}
                  </button>
                </form>
              ) : (
                <>
                  {/* Heading */}
                  <div className="mb-4">
                    <h2 className="text-xl font-bold tracking-tight text-white">
                      {mode === 'login' ? 'Welcome back' : 'Create your account'}
                    </h2>
                    <p className="mt-1 text-xs text-[#8C95AD]">
                      {mode === 'login'
                        ? 'Sign in to access your synced study workspace.'
                        : 'Start tracking subjects, sessions, and revisions in one place.'}
                    </p>
                  </div>

                  {/* Mode Switcher */}
                  <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl border border-[#20263A] bg-[#0B0E16] p-1">
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className={`min-h-[36px] rounded-lg text-xs font-semibold transition ${
                        mode === 'login'
                          ? 'bg-[#7C5CFC] text-white shadow-md shadow-[#7C5CFC]/25'
                          : 'text-[#8C95AD] hover:text-white'
                      }`}
                    >
                      Sign In
                    </button>
                    <button
                      type="button"
                      onClick={() => switchMode('register')}
                      className={`min-h-[36px] rounded-lg text-xs font-semibold transition ${
                        mode === 'register'
                          ? 'bg-[#7C5CFC] text-white shadow-md shadow-[#7C5CFC]/25'
                          : 'text-[#8C95AD] hover:text-white'
                      }`}
                    >
                      Create Account
                    </button>
                  </div>

                  {/* Primary OAuth Providers */}
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleOAuthSignIn('google')}
                      className="flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-xl border border-[#293147] bg-[#161B2B] px-3 text-xs font-semibold text-white transition hover:border-[#414C6B] hover:bg-[#1C2235] active:scale-[0.99] disabled:opacity-50"
                    >
                      {oauthProvider === 'google' ? (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#A78BFA]" />
                      ) : (
                        <GoogleIcon />
                      )}
                      <span>{oauthProvider === 'google' ? 'Opening Google...' : 'Google'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleOAuthSignIn('github')}
                      className="flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-xl border border-[#293147] bg-[#161B2B] px-3 text-xs font-semibold text-white transition hover:border-[#414C6B] hover:bg-[#1C2235] active:scale-[0.99] disabled:opacity-50"
                    >
                      {oauthProvider === 'github' ? (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#A78BFA]" />
                      ) : (
                        <GitHubIcon />
                      )}
                      <span>{oauthProvider === 'github' ? 'Opening GitHub...' : 'GitHub'}</span>
                    </button>
                  </div>

                  {/* Divider */}
                  <div className="my-4 flex items-center gap-3">
                    <div className="h-px flex-1 bg-[#1E2538]" />
                    <span className="text-[11px] font-medium text-[#6C768F]">
                      or continue with email
                    </span>
                    <div className="h-px flex-1 bg-[#1E2538]" />
                  </div>

                  {/* Email / Password Form */}
                  <form
                    onSubmit={mode === 'login' ? handleLogin : handleRegister}
                    className="space-y-3.5"
                  >
                    {mode === 'register' && (
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-[#A6B0C6]">
                          Full Name
                        </label>
                        <div className="relative">
                          <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6B748C]" />
                          <input
                            type="text"
                            required
                            autoComplete="name"
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            placeholder="Alex Morgan"
                            className={inputClass}
                          />
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#A6B0C6]">
                        Email Address
                      </label>
                      <div className="relative">
                        <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6B748C]" />
                        <input
                          type="email"
                          required
                          autoComplete="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@example.com"
                          className={inputClass}
                        />
                      </div>
                    </div>

                    <div>
                      <div className="mb-1.5 flex items-center justify-between">
                        <label className="text-xs font-medium text-[#A6B0C6]">Password</label>
                        {mode === 'login' && (
                          <button
                            type="button"
                            onClick={() => switchMode('forgot')}
                            className="text-[11px] font-medium text-[#A78BFA] transition hover:text-[#C4B5FD]"
                          >
                            Forgot password?
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6B748C]" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder={
                            mode === 'register' ? 'Minimum 8 characters' : 'Enter password'
                          }
                          className={`${inputClass} pr-11`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#757E96] transition hover:bg-[#1A2033] hover:text-white"
                        >
                          {showPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    {mode === 'register' && (
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-[#A6B0C6]">
                          Confirm Password
                        </label>
                        <div className="relative">
                          <KeyRound className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6B748C]" />
                          <input
                            type={showPassword ? 'text' : 'password'}
                            required
                            autoComplete="new-password"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            placeholder="Re-enter password"
                            className={inputClass}
                          />
                        </div>
                      </div>
                    )}

                    <label className="flex cursor-pointer items-center gap-2.5 pt-0.5 text-xs text-[#9BA4BA] select-none">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="h-4 w-4 rounded border-[#313B56] bg-[#0B0E16] accent-[#7C5CFC]"
                      />
                      <span>Remember me on this device</span>
                    </label>

                    <button
                      type="submit"
                      disabled={isBusy}
                      className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#7C5CFC] via-[#6D5DFC] to-[#3B82F6] py-2.5 text-xs font-semibold text-white shadow-lg shadow-[#7C5CFC]/25 transition hover:brightness-110 active:scale-[0.99] disabled:opacity-50"
                    >
                      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                      {loading
                        ? mode === 'login'
                          ? 'Signing in...'
                          : 'Creating account...'
                        : mode === 'login'
                        ? 'Sign In to STUDYFORGE'
                        : 'Create Secure Account'}
                    </button>
                  </form>
                </>
              )}
            </div>

            {/* Security Footer */}
            <div className="mt-4 flex items-center justify-center gap-2 text-center text-[11px] text-[#6E7891]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span>Private RLS Workspace · Offline SQLite Encrypted Cache</span>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
