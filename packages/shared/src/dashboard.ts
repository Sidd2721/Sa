import { addDays, type DateString } from './index';

export type DashboardDevotee = Readonly<{
  userId: string;
  displayName: string;
  centerId: string;
  joinedOn: DateString;
  excludedFromAverages: boolean;
  percentage: number | null;
  filledDates: readonly DateString[];
  lastActivityDate: DateString | null;
}>;

export function centerAverage(devotees: readonly DashboardDevotee[]): number | null {
  const eligible = devotees.filter((devotee) => !devotee.excludedFromAverages);
  if (eligible.length < 5) return null;
  const percentages = eligible.map((devotee) => devotee.percentage ?? 0);
  return Math.round((percentages.reduce((sum, percentage) => sum + percentage, 0) / percentages.length) * 100) / 100;
}

export function filledCount(devotees: readonly DashboardDevotee[], weekStart: DateString): { filled: number; total: number } {
  const weekEnd = addDays(weekStart, 6);
  return {
    filled: devotees.filter((devotee) => devotee.filledDates.some((date) => date >= weekStart && date <= weekEnd)).length,
    total: devotees.length,
  };
}

export function inactiveOverSevenDays(devotees: readonly DashboardDevotee[], today: DateString): readonly DashboardDevotee[] {
  const threshold = addDays(today, -7);
  return devotees.filter((devotee) => (devotee.lastActivityDate ?? addDays(devotee.joinedOn, 7)) < threshold);
}

export function csvCell(value: string | number | null | undefined): string {
  const text = String(value ?? '');
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function toCsv(rows: readonly Readonly<Record<string, string | number | null | undefined>>[], columns: readonly string[]): string {
  return [columns.map(csvCell).join(','), ...rows.map((row) => columns.map((column) => csvCell(row[column])).join(','))].join('\n');
}
