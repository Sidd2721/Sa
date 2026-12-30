const INDIA_TIME_ZONE = 'Asia/Kolkata';

export function indiaDate(value: Date | string = new Date()): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: INDIA_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(date);
}

export function indiaHour(value: Date | string = new Date()): number {
  const date = typeof value === 'string' ? new Date(value) : value;
  return Number(new Intl.DateTimeFormat('en-GB', {
    timeZone: INDIA_TIME_ZONE, hour: '2-digit', hour12: false,
  }).format(date));
}

export function mondayOfWeek(date: string): string {
  const value = new Date(`${date}T00:00:00Z`);
  const day = value.getUTCDay();
  value.setUTCDate(value.getUTCDate() - (day === 0 ? 6 : day - 1));
  return value.toISOString().slice(0, 10);
}

export function daysBetween(start: string, end: string): number {
  const a = Date.parse(`${start}T00:00:00Z`);
  const b = Date.parse(`${end}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

export { INDIA_TIME_ZONE };
