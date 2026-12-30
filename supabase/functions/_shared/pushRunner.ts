export type PushDevice = Readonly<{
  user_id: string;
  token_hash: string;
  token: string;
}>;

export type PushMessagePayload = Readonly<{
  title: string;
  body: string;
  route: string;
  postId?: string;
}>;

export type PushSendOutcome = Readonly<{
  ok: boolean;
  invalidToken: boolean;
  errorCode?: string;
}>;

export type DeliveryRow = Readonly<{
  push_run_id: number;
  post_id: string | null;
  user_id: string;
  token_hash: string;
  state: 'sent' | 'failed';
  error_code: string | null;
}>;

export type PushBatchDb = Readonly<{
  recordDeliveries: (rows: readonly DeliveryRow[]) => Promise<void>;
  deleteInvalidToken: (userId: string, tokenHash: string) => Promise<void>;
  markTokenError: (userId: string, tokenHash: string, errorCode: string) => Promise<void>;
  updateRunCounts: (runId: number) => Promise<{ sent: number; failed: number }>;
  completeRun: (runId: number) => Promise<void>;
}>;

export type PushBatchOptions = Readonly<{
  runId: number;
  postId: string | null;
  devices: readonly PushDevice[];
  alreadySentKeys: ReadonlySet<string>;
  concurrency?: number;
  checkpointSize?: number;
  db: PushBatchDb;
  buildMessage: (device: PushDevice) => PushMessagePayload;
  sendFcm: (token: string, message: PushMessagePayload) => Promise<PushSendOutcome>;
}>;

export async function runPushDeliveryBatch(options: PushBatchOptions): Promise<{
  sent: number;
  failed: number;
  skipped: number;
}> {
  const concurrency = Math.max(1, Math.min(options.concurrency ?? 10, 20));
  const checkpointSize = Math.max(1, options.checkpointSize ?? 50);

  const pending = options.devices.filter(
    (device) => !options.alreadySentKeys.has(`${device.user_id}:${device.token_hash}`),
  );
  const skipped = options.devices.length - pending.length;

  let totalSent = 0;
  let totalFailed = 0;

  for (let offset = 0; offset < pending.length; offset += checkpointSize) {
    const chunk = pending.slice(offset, offset + checkpointSize);
    const results: Array<{
      device: PushDevice;
      outcome: PushSendOutcome;
    }> = new Array(chunk.length);

    let cursor = 0;
    const workerCount = Math.min(concurrency, chunk.length);
    const workers = Array.from({ length: workerCount }, async () => {
      while (true) {
        const index = cursor;
        cursor += 1;
        if (index >= chunk.length) return;
        const device = chunk[index];
        let outcome: PushSendOutcome;
        try {
          outcome = await options.sendFcm(device.token, options.buildMessage(device));
        } catch (err) {
          if (err instanceof Error && err.message === 'SIMULATED_EDGE_CPU_INTERRUPT') {
            throw err;
          }
          outcome = {
            ok: false,
            invalidToken: false,
            errorCode: err instanceof Error ? err.message : 'fcm_error',
          };
        }
        results[index] = { device, outcome };
      }
    });

    await Promise.all(workers);

    const deliveryRows: DeliveryRow[] = results.map(({ device, outcome }) => ({
      push_run_id: options.runId,
      post_id: options.postId,
      user_id: device.user_id,
      token_hash: device.token_hash,
      state: outcome.ok ? 'sent' : 'failed',
      error_code: outcome.errorCode ?? null,
    }));

    await options.db.recordDeliveries(deliveryRows);

    for (const { device, outcome } of results) {
      if (outcome.ok) {
        totalSent += 1;
      } else {
        totalFailed += 1;
        if (outcome.invalidToken) {
          await options.db.deleteInvalidToken(device.user_id, device.token_hash);
        } else {
          await options.db.markTokenError(
            device.user_id,
            device.token_hash,
            outcome.errorCode ?? 'fcm_error',
          );
        }
      }
    }

    await options.db.updateRunCounts(options.runId);
  }

  await options.db.updateRunCounts(options.runId);
  await options.db.completeRun(options.runId);

  return { sent: totalSent, failed: totalFailed, skipped };
}
