const MS_PER_DAY = 86_400_000;

/**
 * Returns today's date as YYYY-MM-DD in local time.
 */
export function getTodayISO(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Parses a strict YYYY-MM-DD date string into UTC midnight timestamp
 * to ensure timezone-safe calendar day comparisons.
 */
export function parseISODateUTC(dateStr: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) {
    throw new Error(`Invalid ISO date string: ${dateStr}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = Date.UTC(year, month - 1, day);
  const check = new Date(utc);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new Error(`Non-existent calendar date: ${dateStr}`);
  }
  return utc;
}

export function isValidISODate(dateStr: string): boolean {
  try {
    parseISODateUTC(dateStr);
    return true;
  } catch {
    return false;
  }
}

/**
 * Signed difference in calendar days: targetDate - referenceDate.
 * Positive means targetDate is in the future; negative means in the past.
 */
export function diffCalendarDays(targetDate: string, referenceDate: string): number {
  const targetMs = parseISODateUTC(targetDate);
  const refMs = parseISODateUTC(referenceDate);
  return Math.round((targetMs - refMs) / MS_PER_DAY);
}

/**
 * Adds signed calendar days to a YYYY-MM-DD date string.
 */
export function addCalendarDays(dateStr: string, days: number): string {
  const ms = parseISODateUTC(dateStr) + days * MS_PER_DAY;
  const d = new Date(ms);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function minISODate(a: string, b: string): string {
  return parseISODateUTC(a) <= parseISODateUTC(b) ? a : b;
}
