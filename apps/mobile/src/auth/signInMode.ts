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
 * Version 1 uses Email + Password login only (accounts are created by staff with
 * temporary passwords and forced password change). Google OAuth, public sign-up,
 * password reset, and Turnstile CAPTCHA stay hidden in v1.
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
  void options.googleAuthFlag;
  void options.pauseSignup;
  void options.requestedMode;
  return {
    v1PasswordOnly: true,
    googleAuthEnabled: false,
    emailAuthEnabled: true,
    turnstileEnabled: false,
    signupDisabled: true,
    resetDisabled: true,
    effectiveMode: 'sign-in',
  };
}
