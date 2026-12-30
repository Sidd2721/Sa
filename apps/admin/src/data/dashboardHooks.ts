import { useState } from 'react';
import { centerAverage, filledCount, inactiveOverSevenDays, type DashboardDevotee, type ReadHook } from '@sadhana/shared';

export type DashboardReadHook<T> = ReadHook<T> & {
  lockedReason?: string | null;
};

export function useCenterScore(rows: readonly DashboardDevotee[], weekStart: DashboardDevotee['joinedOn']): DashboardReadHook<{ average: number | null; filled: number; total: number }> {
  const [retryToken] = useState(0);
  void retryToken;
  const result = { average: centerAverage(rows), ...filledCount(rows, weekStart) };
  return { data: result, status: rows.length ? 'ready' : 'empty', error: null, lockedReason: null, retry: () => undefined };
}

export function useInactiveDevotees(rows: readonly DashboardDevotee[], today: DashboardDevotee['joinedOn']): DashboardReadHook<readonly DashboardDevotee[]> {
  const data = inactiveOverSevenDays(rows, today);
  return { data, status: data.length ? 'ready' : 'empty', error: null, lockedReason: null, retry: () => undefined };
}
