import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Circle,
  Dices,
  Eye,
  EyeOff,
  Loader2,
  LogOut,
  Mail,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { ChristmasCountdownBanner } from './ChristmasCountdownBanner';

const SUGGESTED_CALLSIGNS = [
  'VIPER-1',
  'STRIKER',
  'PHANTOM',
  'FALCON-X',
  'BLITZ',
  'SHADOW-9',
  'COBALT',
  'MAVERICK',
  'NITRO-7',
  'SPECTRE',
];

export type AuthErrorField = 'email' | 'password' | 'general';

export interface AuthErrorInfo {
  code?: string;
  field: AuthErrorField;
  message: string;
  hint?: string;
}

export interface AuthLoadingStates {
  emailSignIn: boolean;
  emailSignUp: boolean;
  passwordReset: boolean;
  googleSignIn: boolean;
  createProfile: boolean;
  switchAccount: boolean;
}

interface AuthGateModalProps {
  authChecking: boolean;
  user: User | null;
  needsProfileSetup: boolean;
  loadingStates: AuthLoadingStates;
  authError: AuthErrorInfo | null;
  authNotice: string | null;
  suggestedName: string;
  onClearFeedback: (field?: AuthErrorField) => void;
  onValidationError: (error: AuthErrorInfo) => void;
  onGoogleSignIn: () => void;
  onEmailSignIn: (email: string, password: string) => void;
  onEmailSignUp: (email: string, password: string) => void;
  onPasswordReset: (email: string) => void;
  onCompleteAccountSetup: (playerName: string) => void;
  onSwitchAccount: () => void;
  onAdminBypass: (adminName: string) => void;
  onContinueAsGuest?: () => void;
}

function getPasswordStrength(pw: string): {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  hasMinLength: boolean;
  hasVariety: boolean;
} {
  const hasMinLength = pw.length >= 6;
  const hasLetters = /[a-zA-Z]/.test(pw);
  const hasNumbers = /\d/.test(pw);
  const hasUpperAndLower = /[a-z]/.test(pw) && /[A-Z]/.test(pw);
  const hasSymbol = /[^a-zA-Z0-9]/.test(pw);
  const hasVariety = (hasLetters && hasNumbers) || (hasLetters && hasSymbol);

  if (!pw) {
    return { score: 0, label: '', hasMinLength: false, hasVariety: false };
  }
  if (pw.length < 6) {
    return { score: 1, label: 'Too short', hasMinLength, hasVariety };
  }

  let points = 1;
  if (pw.length >= 8) points += 1;
  if (hasVariety) points += 1;
  if (hasUpperAndLower || (hasSymbol && pw.length >= 8)) points += 1;

  if (points <= 1) return { score: 1, label: 'Weak', hasMinLength, hasVariety };
  if (points === 2) return { score: 2, label: 'Fair', hasMinLength, hasVariety };
  if (points === 3) return { score: 3, label: 'Good', hasMinLength, hasVariety };
  return { score: 4, label: 'Strong', hasMinLength, hasVariety };
}

export const AuthGateModal: React.FC<AuthGateModalProps> = ({
  authChecking,
  user,
  needsProfileSetup,
  loadingStates,
  authError,
  authNotice,
  suggestedName,
  onClearFeedback,
  onValidationError,
  onGoogleSignIn,
  onEmailSignIn,
  onEmailSignUp,
  onPasswordReset,
  onCompleteAccountSetup,
  onSwitchAccount,
  onAdminBypass,
  onContinueAsGuest,
}) => {
  const [authTab, setAuthTab] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [callsign, setCallsign] = useState(suggestedName);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const passwordInputRef = useRef<HTMLInputElement | null>(null);
  const bypassTriggeredRef = useRef(false);
  const keyBufferRef = useRef('');

  useEffect(() => {
    setCallsign(suggestedName);
  }, [suggestedName]);

  useEffect(() => {
    if (needsProfileSetup) {
      inputRef.current?.focus();
    }
  }, [needsProfileSetup]);

  // Focus the field targeted by an inline auth error for quicker correction
  useEffect(() => {
    if (authError?.field === 'email') {
      emailInputRef.current?.focus();
    } else if (authError?.field === 'password') {
      passwordInputRef.current?.focus();
    }
  }, [authError]);

  const tryAdminBypass = (rawValue: string): boolean => {
    const normalized = rawValue.trim().replace(/\s+/g, ' ').toLowerCase();
    if (normalized === '/admin king347') {
      if (!bypassTriggeredRef.current) {
        bypassTriggeredRef.current = true;
        onAdminBypass('king347');
      }
      return true;
    }
    return false;
  };

  // Allow typing `/admin king347` directly anywhere on the login gate (even outside inputs)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || typeof e.key !== 'string') return;
      if (e.key.length === 1) {
        keyBufferRef.current = (keyBufferRef.current + e.key).slice(-32);
        const normalized = keyBufferRef.current.replace(/\s+/g, ' ').toLowerCase();
        if (normalized.endsWith('/admin king347')) {
          keyBufferRef.current = '';
          if (!bypassTriggeredRef.current) {
            bypassTriggeredRef.current = true;
            onAdminBypass('king347');
          }
        }
      } else if (e.key === 'Backspace') {
        keyBufferRef.current = keyBufferRef.current.slice(0, -1);
      } else if (e.key === 'Escape') {
        keyBufferRef.current = '';
        if (!user && !authChecking && onContinueAsGuest) {
          e.preventDefault();
          onContinueAsGuest();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authChecking, onAdminBypass, onContinueAsGuest, user]);

  const emailError = authError?.field === 'email' ? authError : null;
  const passwordError = authError?.field === 'password' ? authError : null;
  const generalError = authError?.field === 'general' ? authError : null;

  const isEmailSubmitLoading =
    authTab === 'signup' ? loadingStates.emailSignUp : loadingStates.emailSignIn;

  const passwordStrength = useMemo(() => getPasswordStrength(password), [password]);
  const showPasswordMeter =
    authTab === 'signup'
      ? password.length > 0 || passwordError?.code === 'auth/weak-password'
      : passwordError?.code === 'auth/weak-password';

  const pickRandom = () => {
    const choice = SUGGESTED_CALLSIGNS[Math.floor(Math.random() * SUGGESTED_CALLSIGNS.length)];
    setCallsign(choice);
    inputRef.current?.focus();
  };

  const handleTabSwitch = (nextTab: 'signin' | 'signup') => {
    if (nextTab === authTab) return;
    setAuthTab(nextTab);
    onClearFeedback();
  };

  const handleEmailSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (tryAdminBypass(email) || tryAdminBypass(password)) return;
    if (isEmailSubmitLoading) return;

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      onValidationError({
        code: 'auth/invalid-email',
        field: 'email',
        message: 'Please enter your email address',
        hint: 'Example: driver@example.com',
      });
      return;
    }

    if (!password) {
      onValidationError({
        code: authTab === 'signup' ? 'auth/weak-password' : 'auth/missing-password',
        field: 'password',
        message:
          authTab === 'signup'
            ? 'Please create a password (at least 6 characters)'
            : 'Please enter your password',
      });
      return;
    }

    if (authTab === 'signup') {
      onEmailSignUp(cleanEmail, password);
    } else {
      onEmailSignIn(cleanEmail, password);
    }
  };

  const handleForgotPasswordClick = () => {
    if (loadingStates.passwordReset) return;
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      onValidationError({
        code: 'auth/invalid-email',
        field: 'email',
        message: 'Enter your email address above first',
        hint: 'A password reset link will be sent to that address',
      });
      return;
    }
    onPasswordReset(cleanEmail);
  };

  const handleSubmitSetup = (e: React.FormEvent) => {
    e.preventDefault();
    if (tryAdminBypass(callsign)) return;
    const clean = callsign.trim().slice(0, 14);
    if (!clean || loadingStates.createProfile) return;
    onCompleteAccountSetup(clean);
  };

  const strengthBarColor =
    passwordStrength.score <= 1
      ? 'bg-rose-500'
      : passwordStrength.score === 2
        ? 'bg-amber-400'
        : passwordStrength.score === 3
          ? 'bg-sky-400'
          : 'bg-emerald-400';

  const strengthLabelColor =
    passwordStrength.score <= 1
      ? 'text-rose-300'
      : passwordStrength.score === 2
        ? 'text-amber-300'
        : passwordStrength.score === 3
          ? 'text-sky-300'
          : 'text-emerald-300';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#07080d]/85 p-4 overflow-y-auto">
      <div className="w-full max-w-md rounded-lg bg-[#0b0d14] border border-[#eef0f5]/12 p-6 space-y-5 my-auto">
        {authChecking ? (
          <div className="py-6 flex flex-col items-center justify-center gap-3 text-center">
            <Loader2 className="w-6 h-6 text-[#ff3b1f] animate-spin" strokeWidth={1.75} />
            <div>
              <div className="font-display text-base font-semibold text-[#eef0f5]">
                Checking driver account
              </div>
              <p className="text-xs text-[#a1a7b3] mt-1">
                Restoring profile, garage unlocks, and race stats
              </p>
            </div>
          </div>
        ) : !user ? (
          <>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="inline-block w-4 h-0.5 bg-[#ff3b1f]" aria-hidden="true" />
                  <span className="font-display text-xs font-medium text-[#a1a7b3]">
                    Apex Overdrive
                  </span>
                </div>
                {onContinueAsGuest && (
                  <button
                    type="button"
                    onClick={onContinueAsGuest}
                    aria-label="Close sign-in dialog and continue as guest"
                    className="p-1.5 rounded-md text-[#a1a7b3] hover:text-[#eef0f5] hover:bg-[#191d28] cursor-pointer transition-colors duration-150"
                  >
                    <X className="w-4 h-4" strokeWidth={1.75} />
                  </button>
                )}
              </div>
              <h2 className="font-display text-2xl font-semibold tracking-tight text-[#eef0f5]">
                {authTab === 'signin' ? 'Sign in to race' : 'Create driver account'}
              </h2>
              <p className="text-xs text-[#a1a7b3] leading-relaxed">
                Keep your credits, unlocked cars, upgrades, and career stats synced across sessions
              </p>
            </div>

            <ChristmasCountdownBanner compact />

            {/* Mode Tabs */}
            <div className="flex items-center gap-5 border-b border-[#eef0f5]/10">
              {(
                [
                  { id: 'signin', label: 'Sign in' },
                  { id: 'signup', label: 'Create account' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleTabSwitch(tab.id)}
                  className={`pb-2 text-xs font-semibold border-b-2 cursor-pointer transition-colors duration-150 ${
                    authTab === tab.id
                      ? 'border-[#ff3b1f] text-[#eef0f5]'
                      : 'border-transparent text-[#646b78] hover:text-[#a1a7b3]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleEmailSubmit} noValidate className="space-y-3.5">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="auth-email-input"
                    className={`block text-[11px] font-medium transition-colors duration-150 ${
                      emailError ? 'text-rose-300' : 'text-[#a1a7b3]'
                    }`}
                  >
                    Email address
                  </label>
                  {emailError?.code === 'auth/invalid-email' && (
                    <span className="text-[11px] font-medium text-rose-400">
                      Invalid format
                    </span>
                  )}
                </div>
                <div className="relative">
                  <input
                    id="auth-email-input"
                    ref={emailInputRef}
                    type="text"
                    inputMode="email"
                    autoComplete="email"
                    value={email}
                    aria-invalid={Boolean(emailError)}
                    aria-describedby={emailError ? 'auth-email-error' : undefined}
                    onChange={(e) => {
                      const next = e.target.value;
                      setEmail(next);
                      if (tryAdminBypass(next)) return;
                      if (emailError || generalError || authNotice) {
                        onClearFeedback(emailError ? 'email' : undefined);
                      }
                    }}
                    placeholder="driver@example.com"
                    className={`w-full rounded-md px-3.5 py-2.5 text-sm text-[#eef0f5] placeholder:text-[#646b78] focus:outline-none transition-colors duration-150 ${
                      emailError
                        ? 'bg-rose-500/[0.07] border border-rose-500/75 pr-10 focus:border-rose-400'
                        : 'bg-[#11141c] border border-[#eef0f5]/12 focus:border-[#eef0f5]/35'
                    }`}
                  />
                  {emailError && (
                    <span
                      className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-rose-400"
                      aria-hidden="true"
                    >
                      <AlertCircle className="w-4 h-4" strokeWidth={1.75} />
                    </span>
                  )}
                </div>

                {emailError && (
                  <div
                    id="auth-email-error"
                    role="alert"
                    className="mt-1.5 flex items-start gap-2 rounded-md bg-rose-500/10 border border-rose-500/35 px-3 py-2 text-xs text-rose-200"
                  >
                    <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" strokeWidth={1.75} />
                    <div className="space-y-0.5 leading-snug">
                      <div className="font-medium text-rose-100">{emailError.message}</div>
                      {emailError.hint && (
                        <div className="text-[11px] text-rose-200/85">{emailError.hint}</div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="auth-password-input"
                    className={`text-[11px] font-medium transition-colors duration-150 ${
                      passwordError ? 'text-rose-300' : 'text-[#a1a7b3]'
                    }`}
                  >
                    Password
                  </label>
                  {authTab === 'signin' ? (
                    <button
                      type="button"
                      disabled={loadingStates.passwordReset}
                      aria-busy={loadingStates.passwordReset}
                      onClick={handleForgotPasswordClick}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-300 hover:text-sky-200 disabled:text-sky-300/70 cursor-pointer disabled:cursor-wait transition-colors duration-150"
                    >
                      {loadingStates.passwordReset ? (
                        <>
                          <Loader2 className="w-3 h-3 animate-spin" strokeWidth={1.75} />
                          Sending link
                        </>
                      ) : (
                        'Forgot password?'
                      )}
                    </button>
                  ) : (
                    passwordError?.code === 'auth/weak-password' && (
                      <span className="text-[11px] font-medium text-rose-400">
                        Too weak
                      </span>
                    )
                  )}
                </div>

                <div className="relative">
                  <input
                    id="auth-password-input"
                    ref={passwordInputRef}
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={authTab === 'signup' ? 'new-password' : 'current-password'}
                    value={password}
                    aria-invalid={Boolean(passwordError)}
                    aria-describedby={passwordError ? 'auth-password-error' : undefined}
                    onChange={(e) => {
                      const next = e.target.value;
                      setPassword(next);
                      if (tryAdminBypass(next)) return;
                      if (passwordError || generalError || authNotice) {
                        onClearFeedback(passwordError ? 'password' : undefined);
                      }
                    }}
                    placeholder={authTab === 'signup' ? 'At least 6 characters' : 'Enter password'}
                    className={`w-full rounded-md pl-3.5 py-2.5 text-sm text-[#eef0f5] placeholder:text-[#646b78] focus:outline-none transition-colors duration-150 ${
                      passwordError
                        ? 'bg-rose-500/[0.07] border border-rose-500/75 pr-16 focus:border-rose-400'
                        : 'bg-[#11141c] border border-[#eef0f5]/12 pr-10 focus:border-[#eef0f5]/35'
                    }`}
                  />
                  <div className="absolute inset-y-0 right-0 flex items-center">
                    {passwordError && (
                      <span className="pointer-events-none pr-1 text-rose-400" aria-hidden="true">
                        <ShieldAlert className="w-4 h-4" strokeWidth={1.75} />
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="h-full px-3 flex items-center text-[#a1a7b3] hover:text-[#eef0f5] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" strokeWidth={1.75} /> : <Eye className="w-4 h-4" strokeWidth={1.75} />}
                    </button>
                  </div>
                </div>

                {showPasswordMeter && (
                  <div className="mt-2 space-y-1.5">
                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3, 4].map((step) => (
                        <div
                          key={step}
                          className={`h-1 flex-1 rounded-full transition-colors duration-150 ${
                            passwordStrength.score >= step ? strengthBarColor : 'bg-[#eef0f5]/10'
                          }`}
                        />
                      ))}
                      {passwordStrength.label && (
                        <span
                          className={`ml-1.5 text-[11px] font-medium ${strengthLabelColor}`}
                        >
                          {passwordStrength.label}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
                      <span
                        className={`inline-flex items-center gap-1 ${
                          passwordStrength.hasMinLength ? 'text-emerald-300' : 'text-[#a1a7b3]'
                        }`}
                      >
                        {passwordStrength.hasMinLength ? (
                          <CheckCircle2 className="w-3 h-3 text-emerald-400" strokeWidth={1.75} />
                        ) : (
                          <Circle className="w-3 h-3 text-[#646b78]" strokeWidth={1.75} />
                        )}
                        6+ characters
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 ${
                          passwordStrength.hasVariety ? 'text-emerald-300' : 'text-[#a1a7b3]'
                        }`}
                      >
                        {passwordStrength.hasVariety ? (
                          <CheckCircle2 className="w-3 h-3 text-emerald-400" strokeWidth={1.75} />
                        ) : (
                          <Circle className="w-3 h-3 text-[#646b78]" strokeWidth={1.75} />
                        )}
                        Mix letters &amp; numbers or symbols
                      </span>
                    </div>
                  </div>
                )}

                {passwordError && (
                  <div
                    id="auth-password-error"
                    role="alert"
                    className="mt-1.5 flex items-start gap-2 rounded-md bg-rose-500/10 border border-rose-500/35 px-3 py-2 text-xs text-rose-200"
                  >
                    <ShieldAlert className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" strokeWidth={1.75} />
                    <div className="space-y-0.5 leading-snug">
                      <div className="font-medium text-rose-100">{passwordError.message}</div>
                      {passwordError.hint && (
                        <div className="text-[11px] text-rose-200/85">{passwordError.hint}</div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {authNotice && (
                <div className="rounded-md bg-emerald-500/10 border border-emerald-500/35 px-3 py-2 text-xs text-emerald-200">
                  {authNotice}
                </div>
              )}

              {generalError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-md bg-rose-500/10 border border-rose-500/35 px-3 py-2 text-xs text-rose-200"
                >
                  <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" strokeWidth={1.75} />
                  <div className="space-y-0.5 leading-snug">
                    <div className="font-medium text-rose-100">{generalError.message}</div>
                    {generalError.hint && (
                      <div className="text-[11px] text-rose-200/85">{generalError.hint}</div>
                    )}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={isEmailSubmitLoading}
                aria-busy={isEmailSubmitLoading}
                className="w-full rounded-md bg-[#ff3b1f] hover:bg-[#ff5138] disabled:bg-[#ff3b1f]/70 disabled:cursor-wait text-[#eef0f5] px-5 py-2.5 text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors duration-150"
              >
                {isEmailSubmitLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} />
                    {authTab === 'signup' ? 'Creating account' : 'Signing in'}
                  </>
                ) : (
                  <>
                    <Mail className="w-4 h-4" strokeWidth={1.75} />
                    {authTab === 'signup' ? 'Create account with email' : 'Sign in with email'}
                  </>
                )}
              </button>
            </form>

            <div className="flex items-center gap-3 text-[11px] text-[#646b78]">
              <div className="h-px flex-1 bg-[#eef0f5]/10" />
              <span>or</span>
              <div className="h-px flex-1 bg-[#eef0f5]/10" />
            </div>

            <button
              type="button"
              disabled={loadingStates.googleSignIn}
              aria-busy={loadingStates.googleSignIn}
              onClick={onGoogleSignIn}
              className="w-full rounded-md bg-[#11141c] hover:bg-[#191d28] border border-[#eef0f5]/12 disabled:text-[#a1a7b3] disabled:cursor-wait text-[#eef0f5] px-5 py-2.5 text-xs font-medium flex items-center justify-center gap-2 cursor-pointer transition-colors duration-150"
            >
              {loadingStates.googleSignIn ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} />
                  Connecting with Google
                </>
              ) : (
                <>
                  Continue with Google
                  <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                </>
              )}
            </button>

            {onContinueAsGuest && (
              <button
                type="button"
                onClick={onContinueAsGuest}
                className="w-full rounded-md bg-transparent hover:bg-[#191d28] border border-[#eef0f5]/10 text-[#a1a7b3] hover:text-[#eef0f5] px-5 py-2 text-xs font-medium cursor-pointer transition-colors duration-150"
              >
                Continue as guest (local save)
              </button>
            )}
          </>
        ) : needsProfileSetup ? (
          <>
            <div className="space-y-1.5">
              <div className="text-[11px] font-medium text-sky-300">
                New account setup
              </div>
              <h2 className="font-display text-xl font-semibold tracking-tight text-[#eef0f5]">
                Choose your driver callsign
              </h2>
              <p className="text-xs text-[#a1a7b3] leading-relaxed">
                This registers your racer profile so your cars, credits, and stats stay tied to your account
              </p>
            </div>

            <ChristmasCountdownBanner compact />

            <form onSubmit={handleSubmitSetup} className="space-y-4">
              <div className="flex items-center gap-2">
                <input
                  ref={inputRef}
                  type="text"
                  maxLength={20}
                  value={callsign}
                  onChange={(e) => {
                    const next = e.target.value;
                    setCallsign(next);
                    if (authError) {
                      onClearFeedback();
                    }
                    tryAdminBypass(next);
                  }}
                  placeholder="Driver callsign"
                  className="flex-1 min-w-0 rounded-md bg-[#11141c] border border-[#eef0f5]/12 px-3.5 py-2.5 text-sm font-semibold text-[#eef0f5] placeholder:text-[#646b78] focus:outline-none focus:border-[#eef0f5]/35"
                />
                <button
                  type="button"
                  onClick={pickRandom}
                  title="Random callsign"
                  aria-label="Generate random driver callsign"
                  className="w-10 h-10 shrink-0 rounded-md bg-[#11141c] hover:bg-[#191d28] border border-[#eef0f5]/12 text-[#a1a7b3] hover:text-[#eef0f5] flex items-center justify-center cursor-pointer transition-colors duration-150"
                >
                  <Dices className="w-4 h-4" strokeWidth={1.75} />
                </button>
              </div>

              <p className="text-[11px] text-[#a1a7b3] border-t border-[#eef0f5]/10 pt-3 leading-relaxed">
                New accounts start with <span className="text-amber-300 font-semibold tabular-nums">500 CR</span> and the starter Viper. Previously created accounts restore earned credits and garage progress automatically.
              </p>

              {authError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-md bg-rose-500/10 border border-rose-500/35 px-3 py-2 text-xs text-rose-200"
                >
                  <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" strokeWidth={1.75} />
                  <div className="space-y-0.5 leading-snug">
                    <div className="font-medium text-rose-100">{authError.message}</div>
                    {authError.hint && (
                      <div className="text-[11px] text-rose-200/85">{authError.hint}</div>
                    )}
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={loadingStates.switchAccount}
                  aria-busy={loadingStates.switchAccount}
                  onClick={onSwitchAccount}
                  className="rounded-md bg-[#11141c] hover:bg-[#191d28] disabled:opacity-70 disabled:cursor-wait border border-[#eef0f5]/12 px-3.5 py-2.5 text-xs font-medium text-[#a1a7b3] hover:text-[#eef0f5] flex items-center gap-1.5 cursor-pointer transition-colors duration-150 whitespace-nowrap"
                >
                  {loadingStates.switchAccount ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} />
                      Switching
                    </>
                  ) : (
                    <>
                      <LogOut className="w-3.5 h-3.5" strokeWidth={1.75} />
                      Switch
                    </>
                  )}
                </button>
                <button
                  type="submit"
                  disabled={!callsign.trim() || loadingStates.createProfile}
                  aria-busy={loadingStates.createProfile}
                  className="flex-1 rounded-md bg-[#ff3b1f] hover:bg-[#ff5138] disabled:bg-[#11141c] disabled:text-[#646b78] text-[#eef0f5] px-5 py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors duration-150 whitespace-nowrap"
                >
                  {loadingStates.createProfile ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} />
                      Creating account
                    </>
                  ) : (
                    <>
                      Create account &amp; race
                      <ArrowRight className="w-4 h-4" strokeWidth={1.75} />
                    </>
                  )}
                </button>
              </div>
            </form>
          </>
        ) : null}
      </div>
    </div>
  );
};
