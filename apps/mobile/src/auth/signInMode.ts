export type SignInMode = 'sign-in' | 'reset' | 'invited';

export type SignInScreenState = Readonly<{
  emailAuthEnabled: boolean;
  signupDisabled: boolean;
  effectiveMode: SignInMode;
}>;

/**
 * DEFERRED TO PRODUCTION: email sign-up, password login, and password reset stay hidden
 * in UAT unless `VITE_EMAIL_AUTH_ENABLED === 'true'` (once verified SMTP domain is ready).
 */
export function resolveSignInScreenState(options: {
  emailAuthFlag?: string | undefined;
  signupEnabledFlag?: string | undefined;
  pauseSignup: boolean;
  requestedMode: SignInMode;
}): SignInScreenState {
  const emailAuthEnabled = options.emailAuthFlag === 'true';
  const signupDisabled = !emailAuthEnabled || options.pauseSignup || options.signupEnabledFlag === 'false';
  const effectiveMode: SignInMode = !emailAuthEnabled
    ? 'sign-in'
    : signupDisabled && options.requestedMode === 'invited'
      ? 'sign-in'
      : options.requestedMode;
  return { emailAuthEnabled, signupDisabled, effectiveMode };
}
