import http from 'k6/http';
import { check, sleep } from 'k6';

// Free-plan-safe evening peak load simulation:
// - Gradual ramp to 10 VUs with realistic human pacing + post-sync jitter
// - Uses realistic HH:MM sadhana card payload
export const options = {
  stages: [
    { duration: '30s', target: 5 },
    { duration: '2m', target: 10 },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.02'],
    http_req_duration: ['p(95)<1500'],
  },
};

function indiaDateToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

export default function () {
  const base = (__ENV.SUPABASE_URL || '').replace(/\/$/, '');
  const token = __ENV.SUPABASE_TEST_TOKEN;
  const apikey = __ENV.SUPABASE_PUBLISHABLE_KEY || __ENV.SUPABASE_ANON_KEY || '';
  if (!base || !token) throw new Error('SUPABASE_URL and SUPABASE_TEST_TOKEN are required');

  const cardDate = __ENV.TEST_CARD_DATE || indiaDateToday();
  const headers = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    ...(apikey ? { apikey } : {}),
  };

  const payload = {
    sleep: '22:00',
    wake: '04:30',
    chanting_rounds: 16,
    reading_minutes: 30,
    hearing_minutes: 30,
    morning_program: true,
    sloka_minutes: 15,
    day_rest_minutes: 20,
    seva_minutes: 45,
  };

  const saveRes = http.post(
    `${base}/functions/v1/save-entry`,
    JSON.stringify({
      cardDate,
      payload,
      markComplete: false,
      clientVersion: null,
    }),
    { headers },
  );

  check(saveRes, {
    'save-entry status is < 500': (res) => res.status < 500,
    'save-entry returns saved or conflict': (res) => res.status === 200 || res.status === 409,
  });

  // Post-sync jitter (spreads 2,000-device announcement refresh burst over several seconds)
  sleep(1 + Math.random() * 4);

  const syncRes = http.post(
    `${base}/rest/v1/rpc/sync_posts`,
    JSON.stringify({ p_cursor: null }),
    { headers },
  );

  check(syncRes, {
    'sync_posts responds < 500': (res) => res.status < 500,
  });

  sleep(2 + Math.random() * 3);
}
