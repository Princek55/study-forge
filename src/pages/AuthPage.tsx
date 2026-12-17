import { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Cloud,
  Eye,
  EyeOff,
  Flame,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  Settings2,
  ShieldCheck,
  User,
} from 'lucide-react';
import {
  clearRuntimeSupabaseConfig,
  getAuthRedirectUrl,
  getRememberMePreference,
  getSupabaseClient,
  getSupabasePublicConfig,
  saveRuntimeSupabaseConfig,
  setRememberMePreference,
} from '@/services/supabaseClient';

type AuthMode = 'login' | 'register' | 'forgot' | 'verify_pending';

interface AuthPageProps {
  onConfigChanged?: () => void;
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
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);

  // Optional runtime Supabase setup if .env is not yet populated
  const publicConfig = getSupabasePublicConfig();
  const [showSetup, setShowSetup] = useState(publicConfig.source === 'unconfigured');
  const [setupUrl, setSetupUrl] = useState(publicConfig.url);
  const [setupAnonKey, setSetupAnonKey] = useState(publicConfig.anonKey);

  const resetMessages = () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setUnverifiedEmail(null);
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
          setInfoMsg('Your email is not verified yet. Please check your inbox or resend the verification link.');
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

  const handleGoogleSignIn = async () => {
    resetMessages();
    const client = getSupabaseClient();
    if (!client) {
      setShowSetup(true);
      setErrorMsg('Please configure your Supabase Project URL and Anon Key first.');
      return;
    }
    setLoading(true);
    try {
      setRememberMePreference(rememberMe);
      const { error } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: getAuthRedirectUrl(),
        },
      });
      if (error) {
        setErrorMsg(error.message);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google Sign-In failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen w-screen items-center justify-center overflow-y-auto bg-[#0C0E14] px-4 py-8 text-[#E6E8F0]">
      {/* Ambient background glow */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-32 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-[#7C5CFC]/15 blur-[120px]" />
        <div className="absolute right-0 bottom-0 h-80 w-80 rounded-full bg-[#3B82F6]/10 blur-[120px]" />
      </div>

      <div className="relative z-10 w-full max-w-md space-y-5">
        {/* Brand header */}
        <div className="flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#7C5CFC]/40 bg-[#7C5CFC]/15 text-[#A78BFA] shadow-lg shadow-[#7C5CFC]/10">
            <Flame className="h-6 w-6" />
          </div>
          <h1 className="mt-3 text-xl font-bold tracking-wider text-white">STUDYFORGE</h1>
          <p className="mt-1 text-xs text-[#8C95AD]">
            Multi-Device Cloud Study OS · Windows &amp; Android Sync
          </p>
        </div>

        {/* Main card */}
        <div className="rounded-2xl border border-[#23293B] bg-[#111420]/95 p-6 shadow-2xl backdrop-blur-md">
          {/* Status & Connection Header */}
          <div className="mb-5 flex items-center justify-between border-b border-[#1E2436] pb-3">
            <div className="flex items-center gap-2 text-xs">
              <Cloud
                className={`h-3.5 w-3.5 ${
                  publicConfig.source !== 'unconfigured' ? 'text-emerald-400' : 'text-amber-400'
                }`}
              />
              <span className="text-[#9BA4BA]">
                {publicConfig.source !== 'unconfigured'
                  ? 'Supabase Cloud Connected'
                  : 'Supabase Setup Required'}
              </span>
            </div>
            {publicConfig.source !== 'env' && (
              <button
                type="button"
                onClick={() => setShowSetup((v) => !v)}
                className="flex items-center gap-1 rounded-md border border-[#252B3D] bg-[#161A27] px-2 py-1 text-[11px] text-[#A5AFC7] hover:border-[#7C5CFC]/50 hover:text-white"
              >
                <Settings2 className="h-3 w-3" />
                {showSetup ? 'Hide Setup' : 'Configure'}
              </button>
            )}
          </div>

          {errorMsg && (
            <div className="mb-4 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          {infoMsg && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span>{infoMsg}</span>
            </div>
          )}

          {showSetup ? (
            <form onSubmit={handleSaveSetup} className="space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-white">Connect Your Supabase Project</h2>
                <p className="mt-1 text-[11px] text-[#8C95AD]">
                  Enter your public Supabase Project URL and Anon Key (never enter a service_role key).
                </p>
              </div>
              <div>
                <label className="block text-xs text-[#9BA4BA]">Supabase Project URL</label>
                <input
                  type="url"
                  required
                  value={setupUrl}
                  onChange={(e) => setSetupUrl(e.target.value)}
                  placeholder="https://your-project.supabase.co"
                  className="mt-1 w-full rounded-xl border border-[#252B3D] bg-[#0B0D13] px-3 py-2.5 text-xs text-white focus:border-[#7C5CFC] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9BA4BA]">Supabase Anon / Publishable Key</label>
                <input
                  type="password"
                  required
                  value={setupAnonKey}
                  onChange={(e) => setSetupAnonKey(e.target.value)}
                  placeholder="eyJhbGciOi..."
                  className="mt-1 w-full rounded-xl border border-[#252B3D] bg-[#0B0D13] px-3 py-2.5 text-xs text-white focus:border-[#7C5CFC] focus:outline-none"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                {publicConfig.source === 'runtime' && (
                  <button
                    type="button"
                    onClick={() => {
                      clearRuntimeSupabaseConfig();
                      setSetupUrl('');
                      setSetupAnonKey('');
                      onConfigChanged?.();
                    }}
                    className="rounded-lg border border-[#2B3348] px-3 py-2 text-xs text-[#9BA4BA] hover:text-white"
                  >
                    Clear
                  </button>
                )}
                <button
                  type="submit"
                  className="ml-auto rounded-xl bg-[#7C5CFC] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#6A48F5]"
                >
                  Save Connection
                </button>
              </div>
            </form>
          ) : mode === 'verify_pending' ? (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#3B82F6]/35 bg-[#3B82F6]/15 text-[#60A5FA]">
                <Mail className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-white">Verify Your Email</h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[#8C95AD]">
                  We sent a confirmation link to{' '}
                  <span className="font-medium text-white">{unverifiedEmail ?? email}</span>.
                  Click the link to activate your private workspace, then sign in.
                </p>
              </div>
              <div className="flex flex-col gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleResendVerification}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#2B3348] bg-[#161A27] py-2.5 text-xs font-medium text-white hover:border-[#7C5CFC]"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                  Resend Verification Email
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetMessages();
                    setMode('login');
                  }}
                  className="w-full rounded-xl bg-[#7C5CFC] py-2.5 text-xs font-semibold text-white hover:bg-[#6A48F5]"
                >
                  Back to Sign In
                </button>
              </div>
            </div>
          ) : mode === 'forgot' ? (
            <form onSubmit={handleForgotPassword} className="space-y-4">
              <button
                type="button"
                onClick={() => {
                  resetMessages();
                  setMode('login');
                }}
                className="flex items-center gap-1.5 text-xs text-[#8C95AD] hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back to Sign In
              </button>
              <div>
                <h2 className="text-base font-semibold text-white">Reset Password</h2>
                <p className="mt-1 text-xs text-[#8C95AD]">
                  Enter your account email and we will send a secure password recovery link.
                </p>
              </div>
              <div>
                <label className="block text-xs text-[#9BA4BA]">Email Address</label>
                <div className="relative mt-1">
                  <Mail className="absolute top-3 left-3 h-3.5 w-3.5 text-[#757E96]" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-[#252B3D] bg-[#0B0D13] py-2.5 pr-3 pl-9 text-xs text-white focus:border-[#7C5CFC] focus:outline-none"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-[#7C5CFC] py-2.5 text-xs font-semibold text-white transition hover:bg-[#6A48F5] disabled:opacity-50"
              >
                {loading ? 'Sending Reset Link...' : 'Send Reset Link'}
              </button>
            </form>
          ) : (
            <>
              {/* Tabs */}
              <div className="mb-5 grid grid-cols-2 rounded-xl border border-[#22283A] bg-[#0B0D13] p-1">
                <button
                  type="button"
                  onClick={() => {
                    resetMessages();
                    setMode('login');
                  }}
                  className={`rounded-lg py-2 text-xs font-semibold transition ${
                    mode === 'login'
                      ? 'bg-[#7C5CFC] text-white shadow'
                      : 'text-[#8C95AD] hover:text-white'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetMessages();
                    setMode('register');
                  }}
                  className={`rounded-lg py-2 text-xs font-semibold transition ${
                    mode === 'register'
                      ? 'bg-[#7C5CFC] text-white shadow'
                      : 'text-[#8C95AD] hover:text-white'
                  }`}
                >
                  Create Account
                </button>
              </div>

              <form onSubmit={mode === 'login' ? handleLogin : handleRegister} className="space-y-3.5">
                {mode === 'register' && (
                  <div>
                    <label className="block text-xs text-[#9BA4BA]">Full Name</label>
                    <div className="relative mt-1">
                      <User className="absolute top-3 left-3 h-3.5 w-3.5 text-[#757E96]" />
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Alex Morgan"
                        className="w-full rounded-xl border border-[#252B3D] bg-[#0B0D13] py-2.5 pr-3 pl-9 text-xs text-white focus:border-[#7C5CFC] focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs text-[#9BA4BA]">Email Address</label>
                  <div className="relative mt-1">
                    <Mail className="absolute top-3 left-3 h-3.5 w-3.5 text-[#757E96]" />
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full rounded-xl border border-[#252B3D] bg-[#0B0D13] py-2.5 pr-3 pl-9 text-xs text-white focus:border-[#7C5CFC] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label className="block text-xs text-[#9BA4BA]">Password</label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => {
                          resetMessages();
                          setMode('forgot');
                        }}
                        className="text-[11px] font-medium text-[#A78BFA] hover:text-[#C4B5FD]"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative mt-1">
                    <Lock className="absolute top-3 left-3 h-3.5 w-3.5 text-[#757E96]" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter password'}
                      className="w-full rounded-xl border border-[#252B3D] bg-[#0B0D13] py-2.5 pr-9 pl-9 text-xs text-white focus:border-[#7C5CFC] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute top-2.5 right-3 text-[#757E96] hover:text-white"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {mode === 'register' && (
                  <div>
                    <label className="block text-xs text-[#9BA4BA]">Confirm Password</label>
                    <div className="relative mt-1">
                      <KeyRound className="absolute top-3 left-3 h-3.5 w-3.5 text-[#757E96]" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                        className="w-full rounded-xl border border-[#252B3D] bg-[#0B0D13] py-2.5 pr-3 pl-9 text-xs text-white focus:border-[#7C5CFC] focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                <label className="flex cursor-pointer items-center gap-2 pt-0.5 text-xs text-[#9BA4BA]">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-[#7C5CFC]"
                  />
                  <span>Remember me on this device</span>
                </label>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-xl bg-gradient-to-r from-[#7C5CFC] to-[#3B82F6] py-2.5 text-xs font-semibold text-white shadow-lg shadow-[#7C5CFC]/20 transition hover:brightness-110 disabled:opacity-50"
                >
                  {loading
                    ? mode === 'login'
                      ? 'Signing in...'
                      : 'Creating account...'
                    : mode === 'login'
                    ? 'Sign In to STUDYFORGE'
                    : 'Create Secure Account'}
                </button>
              </form>

              {/* Divider + Optional Google OAuth */}
              <div className="my-4 flex items-center gap-3">
                <div className="h-px flex-1 bg-[#202638]" />
                <span className="text-[11px] text-[#6B748C]">or continue with</span>
                <div className="h-px flex-1 bg-[#202638]" />
              </div>

              <button
                type="button"
                disabled={loading}
                onClick={handleGoogleSignIn}
                className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-[#272E42] bg-[#161A27] py-2.5 text-xs font-medium text-white transition hover:border-[#3A435E] hover:bg-[#1B2030] disabled:opacity-50"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.8 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.8 9.1-9.2 0-.6-.1-1.1-.2-1.6H12z"
                  />
                </svg>
                Continue with Google
              </button>
            </>
          )}
        </div>

        {/* Security footer */}
        <div className="flex items-center justify-center gap-2 text-[11px] text-[#6F7890]">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
          <span>Row-Level Security Isolated · Offline SQLite Encrypted Cache</span>
        </div>
      </div>
    </div>
  );
}
