export type SignInMode = 'sign-in' | 'reset' | 'invited';

export type SignInScreenState = Readonly<{
  v1PasswordOnly: boolean;
  googleAuthEnabled: boolean;
  emailAuthEnabled: boolean;
  turnstileEnabled: boolean;
  signupDisabled: boolean;
  resetDisabled: boolean;
  effectiveMode: SignInMode;
}>;

/**
 * Consumer sign-in supports Google OAuth and staff-issued Email + Password.
 * Public sign-up, password reset and Turnstile stay disabled until their
 * production prerequisites are approved. Google can be explicitly disabled
 * with VITE_GOOGLE_AUTH_ENABLED=false for a controlled fallback build.
 */
export function resolveSignInScreenState(options: {
  emailAuthFlag?: string | undefined;
  signupEnabledFlag?: string | undefined;
  googleAuthFlag?: string | undefined;
  pauseSignup: boolean;
  requestedMode: SignInMode;
}): SignInScreenState {
  void options.emailAuthFlag;
  void options.signupEnabledFlag;
  void options.pauseSignup;
  void options.requestedMode;
  const googleAuthEnabled = options.googleAuthFlag?.trim().toLowerCase() !== 'false';
  return {
    v1PasswordOnly: false,
    googleAuthEnabled,
    emailAuthEnabled: true,
    turnstileEnabled: false,
    signupDisabled: true,
    resetDisabled: true,
    effectiveMode: 'sign-in',
  };
}
