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
 * Version 1 is password-only: accounts are issued by staff and public sign-up,
 * password reset, Turnstile and Google OAuth stay disabled until their release
 * prerequisites are approved. Google can be explicitly enabled for a later
 * release with VITE_GOOGLE_AUTH_ENABLED=true.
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
  const googleAuthEnabled = options.googleAuthFlag?.trim().toLowerCase() === 'true';
  return {
    v1PasswordOnly: true,
    googleAuthEnabled,
    emailAuthEnabled: true,
    turnstileEnabled: false,
    signupDisabled: true,
    resetDisabled: true,
    effectiveMode: 'sign-in',
  };
}
