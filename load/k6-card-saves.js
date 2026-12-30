import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = { vus: 20, duration: '10m', thresholds: { http_req_failed: ['rate<0.01'] } };

export default function () {
  const base = __ENV.SUPABASE_URL;
  const token = __ENV.SUPABASE_TEST_TOKEN;
  if (!base || !token) throw new Error('SUPABASE_URL and SUPABASE_TEST_TOKEN are required');
  const response = http.post(`${base}/functions/v1/save-entry`, JSON.stringify({ cardDate: '2026-12-29', payload: { sleep: 7 }, markComplete: false, clientVersion: null }), { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } });
  check(response, { 'save endpoint responds': (res) => res.status < 500 });
  sleep(Math.random() * 2);
}
