export type GateState = {
  signedIn: boolean;
  consentCurrent: boolean;
  profileComplete: boolean;
  under18: boolean;
  guardianConfirmed: boolean;
  status: 'pending' | 'active' | 'suspended' | 'expired' | 'blocked';
  remindersExplained: boolean;
};

export type MobileRoute = 'sign-in' | 'consent' | 'profile' | 'guardian' | 'pending' | 'blocked' | 'reminders' | 'today';

export function firstRequiredRoute(state: GateState): MobileRoute {
  if (!state.signedIn) return 'sign-in';
  if (!state.consentCurrent) return 'consent';
  if (!state.profileComplete) return 'profile';
  if (state.under18 && !state.guardianConfirmed) return 'guardian';
  if (state.status === 'pending') return 'pending';
  if (state.status === 'suspended' || state.status === 'expired' || state.status === 'blocked') return 'blocked';
  if (!state.remindersExplained) return 'reminders';
  return 'today';
}
