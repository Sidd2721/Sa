import { useCallback, useEffect, useState } from 'react';
import type { HookState } from '@sadhana/shared';
import { getSupabaseClient, missingConfigurationError } from '../auth/client';

export type DashboardSummary = { active: number; pending: number; centers: number };

export function useDashboardSummary(enabled = true): HookState<DashboardSummary> {
  const client = getSupabaseClient();
  const configurationError = missingConfigurationError();
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [status, setStatus] = useState<HookState<DashboardSummary>['status']>(configurationError ? 'error' : 'loading');
  const [error, setError] = useState<string | null>(configurationError);
  const [lockedReason, setLockedReason] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!enabled) {
      setStatus('ready');
      setError(null);
      setLockedReason(null);
      return;
    }
    if (!client) {
      setStatus('error');
      setError(configurationError ?? 'AUTH_NOT_CONFIGURED');
      return;
    }
    if (!navigator.onLine) {
      setStatus('offline');
      setError(null);
      return;
    }
    setStatus('loading');
    setError(null);
    const session = await client.auth.getSession();
    if (session.error) {
      setStatus('error');
      setError(session.error.message);
      return;
    }
    if (!session.data.session?.user) {
      setStatus('empty');
      setLockedReason('Sign in with an authorized staff account.');
      return;
    }
    const context = await client.rpc('current_staff_context');
    if (context.error) {
      setStatus('error');
      setError(context.error.message);
      setLockedReason('Staff access requires two-factor authenticator verification.');
      return;
    }
    const [active, pending, centers] = await Promise.all([
      client.from('profiles').select('user_id', { count: 'exact', head: true }).eq('status', 'active'),
      client.from('profiles').select('user_id', { count: 'exact', head: true }).eq('status', 'pending'),
      client.from('centers').select('id', { count: 'exact', head: true }),
    ]);
    const queryError = active.error ?? pending.error ?? centers.error;
    if (queryError) {
      setStatus('error');
      setError(queryError.message);
      return;
    }
    setData({ active: active.count ?? 0, pending: pending.count ?? 0, centers: centers.count ?? 0 });
    setLockedReason(null);
    setStatus('ready');
  }, [client, configurationError, enabled]);

  useEffect(() => { void refresh(); }, [refresh]);
  return { data, status, error, retry: () => { void refresh(); }, lockedReason };
}
