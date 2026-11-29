import { describe, expect, it } from 'vitest';
import {
  addCalendarDays,
  diffCalendarDays,
  getTodayISO,
  isValidISODate,
  minISODate,
  parseISODateUTC,
} from '../src/domain/dateUtils';

describe('dateUtils', () => {
  it('formats local date as YYYY-MM-DD', () => {
    expect(getTodayISO(new Date(2026, 3, 5))).toBe('2026-04-05');
  });

  it('validates strict ISO dates and rejects invalid or non-existent calendar dates', () => {
    expect(isValidISODate('2026-02-28')).toBe(true);
    expect(isValidISODate('2026-02-30')).toBe(false);
    expect(isValidISODate('2026/02/28')).toBe(false);
    expect(() => parseISODateUTC('not-a-date')).toThrow('Invalid ISO date string');
    expect(() => parseISODateUTC('2025-02-29')).toThrow('Non-existent calendar date');
  });

  it('computes signed calendar day differences, additions, and minimums', () => {
    expect(diffCalendarDays('2026-04-10', '2026-04-01')).toBe(9);
    expect(diffCalendarDays('2026-03-30', '2026-04-01')).toBe(-2);
    expect(addCalendarDays('2026-03-30', 3)).toBe('2026-04-02');
    expect(minISODate('2026-04-05', '2026-04-01')).toBe('2026-04-01');
    expect(minISODate('2026-04-01', '2026-04-05')).toBe('2026-04-01');
  });
});
