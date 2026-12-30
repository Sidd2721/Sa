export const STAFF_IDLE_MS = 30 * 60 * 1000;

export function staffSessionExpired(lastActivityAt: number, now = Date.now()): boolean {
  return now - lastActivityAt >= STAFF_IDLE_MS;
}

export function canUseDashboard(input: { role: 'in_charge' | 'admin' | null; aal: 'aal1' | 'aal2'; active: boolean; accessUntil: string | null; today: string }): boolean {
  if (!input.role || input.aal !== 'aal2' || !input.active) return false;
  return input.accessUntil === null || input.accessUntil >= input.today;
}
