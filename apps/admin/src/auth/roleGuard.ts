export type DashboardSession = { signedIn: boolean; aal: 'aal1' | 'aal2'; role: 'devotee' | 'in_charge' | 'admin'; idleMinutes: number };

export function dashboardAccess(session: DashboardSession): 'sign-in' | 'totp' | 'idle-timeout' | 'forbidden' | 'dashboard' {
  if (!session.signedIn) return 'sign-in';
  if (session.idleMinutes >= 30) return 'idle-timeout';
  if (session.role === 'devotee') return 'forbidden';
  if (session.aal !== 'aal2') return 'totp';
  return 'dashboard';
}
