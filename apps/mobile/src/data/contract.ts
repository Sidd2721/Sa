import type { ReadHook, ReadStatus, WriteHook, WriteState } from '@sadhana/shared';

export type { ReadHook, ReadStatus, WriteHook, WriteState };

export const emptyRead = <T>(): ReadHook<T> => ({
  data: null,
  status: 'loading',
  error: null,
  lockedReason: null,
  retry: () => undefined,
});
