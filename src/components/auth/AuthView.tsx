import { useState } from 'react';
import { ArrowLeft, Eye, EyeOff, MailCheck, ShieldAlert } from 'lucide-react';
import {
  isFirebaseConfigured,
  mapFirebaseAuthError,
  refreshCurrentUser,
  registerWithEmailAuth,
  resendVerificationEmail,
  sendPasswordReset,
  signInWithEmailAuth,
  signInWithGoogleAuth,
} from '../../services/firebaseClient';

export type AuthMode = 'signin' | 'signup' | 'forgot' | 'verify';

interface AuthViewProps {
  initialMode?: AuthMode;
  userEmail?: string;
  onBackToLanding: () => void;
  onExploreDemo: () => void;
  onAuthenticated: () => void;
  onLogout?: () => void;
}

export function AuthView({
  initialMode = 'signin',
  userEmail = '',
  onBackToLanding,
  onExploreDemo,
  onAuthenticated,
  onLogout,
}: AuthViewProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState(userEmail);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const firebaseReady = isFirebaseConfigured();

  const handleGoogle = async () => {
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      await signInWithGoogleAuth();
      onAuthenticated();
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const user = await signInWithEmailAuth(email, password);
      if (!user.emailVerified) {
        setMode('verify');
        setInfo('Please verify your email address to access your merchant dashboard.');
      } else {
        onAuthenticated();
      }
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (fullName.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      setError('Password must be at least 8 characters and include both letters and numbers.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!acceptedTerms) {
      setError('Please acknowledge the Terms & Privacy policy.');
      return;
    }

    setLoading(true);
    try {
      await registerWithEmailAuth(fullName, email, password);
      setMode('verify');
      setInfo('Verification email sent! Please check your inbox and verify your email.');
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      await sendPasswordReset(email);
      setInfo('Password reset email sent if an account exists for that address.');
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleCheckVerification = async () => {
    setError(null);
    setLoading(true);
    try {
      const refreshed = await refreshCurrentUser();
      if (refreshed?.emailVerified) {
        onAuthenticated();
      } else {
        setError('Email is not verified yet. Please click the link in your email.');
      }
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      await resendVerificationEmail();
      setInfo('Verification email re-sent. Please check your inbox and spam folder.');
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#faf8f4] px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-md">
        <button
          type="button"
          onClick={onBackToLanding}
          className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-emerald-800"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to VyapNexa AI
        </button>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-800 text-white">
              <img src="/logo.svg" alt="" className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">
                {mode === 'signin'
                  ? 'Sign In to VyapNexa AI'
                  : mode === 'signup'
                    ? 'Create Merchant Account'
                    : mode === 'forgot'
                      ? 'Reset Password'
                      : 'Verify Your Email'}
              </h1>
              <p className="text-xs text-slate-500">Intelligence for Every Local Store</p>
            </div>
          </div>

          {!firebaseReady && (
            <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
              <div className="flex items-start gap-2">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                <div>
                  <p className="font-semibold">Firebase Authentication Not Configured</p>
                  <p className="mt-1 text-amber-800">
                    Add <code className="rounded bg-amber-100 px-1">VITE_FIREBASE_*</code> variables
                    to <code className="rounded bg-amber-100 px-1">.env.local</code> to enable
                    Google and Email Sign-In. You can still test all features in Demo Mode.
                  </p>
                </div>
              </div>
            </div>
          )}

          {error && (
            <p role="alert" className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {error}
            </p>
          )}
          {info && (
            <p role="status" className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
              {info}
            </p>
          )}

          {mode === 'verify' ? (
            <div className="mt-5 space-y-3 text-sm">
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                <MailCheck className="h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
                <span>
                  We sent a verification link to <strong>{email || 'your email'}</strong>. Verify
                  your email to unlock your cloud merchant store.
                </span>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleCheckVerification()}
                className="w-full rounded-xl bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
              >
                {loading ? 'Checking...' : "I've Verified — Continue"}
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleResendVerification()}
                className="w-full rounded-xl border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Resend Verification Email
              </button>
              {onLogout && (
                <button
                  type="button"
                  onClick={onLogout}
                  className="w-full text-center text-xs text-slate-500 hover:text-slate-700"
                >
                  Sign Out
                </button>
              )}
            </div>
          ) : mode === 'forgot' ? (
            <form onSubmit={handleForgot} className="mt-5 space-y-4">
              <div>
                <label htmlFor="auth-forgot-email" className="block text-xs font-medium text-slate-700">
                  Email Address
                </label>
                <input
                  id="auth-forgot-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={loading || !firebaseReady}
                className="w-full rounded-xl bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
              >
                {loading ? 'Sending...' : 'Send Reset Link'}
              </button>
              <button
                type="button"
                onClick={() => { setMode('signin'); setError(null); setInfo(null); }}
                className="w-full text-center text-xs font-medium text-emerald-800 hover:underline"
              >
                Back to Sign In
              </button>
            </form>
          ) : (
            <>
              <div className="mt-5">
                <button
                  type="button"
                  disabled={loading || !firebaseReady}
                  onClick={() => void handleGoogle()}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Continue with Google
                </button>
              </div>

              <div className="my-4 flex items-center gap-3 text-[11px] text-slate-400">
                <span className="h-px flex-1 bg-slate-200" />
                <span>OR</span>
                <span className="h-px flex-1 bg-slate-200" />
              </div>

              <form onSubmit={mode === 'signin' ? handleSignIn : handleSignUp} className="space-y-3.5">
                {mode === 'signup' && (
                  <div>
                    <label htmlFor="auth-name" className="block text-xs font-medium text-slate-700">
                      Full Name
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Ramesh Kumar"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                )}

                <div>
                  <label htmlFor="auth-email" className="block text-xs font-medium text-slate-700">
                    Email Address
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="owner@myshop.com"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="auth-password" className="block text-xs font-medium text-slate-700">
                    Password
                  </label>
                  <div className="relative mt-1">
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-10 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-700"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {mode === 'signup' && (
                  <>
                    <div>
                      <label htmlFor="auth-confirm" className="block text-xs font-medium text-slate-700">
                        Confirm Password
                      </label>
                      <input
                        id="auth-confirm"
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <label className="flex items-start gap-2 text-xs text-slate-600">
                      <input
                        type="checkbox"
                        checked={acceptedTerms}
                        onChange={(e) => setAcceptedTerms(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-800"
                      />
                      <span>
                        I agree to the VyapNexa AI Terms of Service and Privacy Policy.
                      </span>
                    </label>
                  </>
                )}

                {mode === 'signin' && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => { setMode('forgot'); setError(null); setInfo(null); }}
                      className="text-xs font-medium text-emerald-800 hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading || !firebaseReady}
                  className="w-full rounded-xl bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
                >
                  {loading
                    ? 'Please wait...'
                    : mode === 'signin'
                      ? 'Sign In'
                      : 'Create Account'}
                </button>
              </form>

              <p className="mt-4 text-center text-xs text-slate-600">
                {mode === 'signin' ? (
                  <>
                    New merchant?{' '}
                    <button
                      type="button"
                      onClick={() => { setMode('signup'); setError(null); setInfo(null); }}
                      className="font-semibold text-emerald-800 hover:underline"
                    >
                      Create an account
                    </button>
                  </>
                ) : (
                  <>
                    Already have an account?{' '}
                    <button
                      type="button"
                      onClick={() => { setMode('signin'); setError(null); setInfo(null); }}
                      className="font-semibold text-emerald-800 hover:underline"
                    >
                      Sign In
                    </button>
                  </>
                )}
              </p>
            </>
          )}

          <div className="mt-5 border-t border-slate-200 pt-4 text-center">
            <button
              type="button"
              onClick={onExploreDemo}
              className="text-xs font-medium text-slate-600 hover:text-emerald-800"
            >
              Or explore the isolated Live Demo without an account →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
