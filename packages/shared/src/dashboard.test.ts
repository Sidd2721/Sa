import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { centerAverage, csvCell, filledCount, inactiveOverSevenDays, toCsv, type DashboardDevotee } from './dashboard.js';

const devotee = (id: string, percentage: number | null, excludedFromAverages = false): DashboardDevotee => ({
  userId: id, displayName: id, centerId: 'center-a', joinedOn: '2026-12-01', excludedFromAverages, percentage,
  filledDates: ['2026-12-28'], lastActivityDate: '2026-12-28',
});

describe('dashboard calculations', () => {
  it('hides averages below five eligible devotees and excludes only marked batches', () => {
    assert.equal(centerAverage([devotee('a', 100), devotee('b', 80), devotee('c', 60), devotee('d', 40)]), null);
    assert.equal(centerAverage([devotee('a', 100), devotee('b', 80), devotee('c', 60), devotee('d', 40), devotee('e', 20), devotee('excluded', 0, true)]), 60);
  });
  it('calculates filled X of Y and inactive devotees from activity', () => {
    const rows = [devotee('a', 50), { ...devotee('b', 40), filledDates: [], lastActivityDate: null }];
    assert.deepEqual(filledCount(rows, '2026-12-28'), { filled: 1, total: 2 });
    assert.deepEqual(inactiveOverSevenDays(rows, '2026-12-29').map((row) => row.userId), ['b']);
  });
  it('escapes spreadsheet formulas', () => {
    assert.equal(csvCell('=1+1'), '"\'=1+1"');
    assert.equal(toCsv([{ name: 'A', value: '=2+2' }], ['name', 'value']), '"name","value"\n"A","\'=2+2"');
  });
});
