const target = process.env.UPTIME_URL;
if (!target) { console.error('BLOCKED: set UPTIME_URL in the monitoring environment.'); process.exit(2); }
const response = await fetch(target, { signal: AbortSignal.timeout(10_000) });
if (!response.ok) { console.error(`uptime failed: ${response.status}`); process.exit(1); }
console.log(`uptime passed: ${response.status}`);
