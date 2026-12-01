/**
 * Pure date and 6-day working-week utilities (Monday–Saturday working, Sunday off).
 */

export function getMonthBounds(year: number, month: number): {
  startDate: Date;
  endDate: Date;
  daysInMonth: number;
} {
  const startDate = new Date(Date.UTC(year, month - 1, 1));
  const endDate = new Date(Date.UTC(year, month, 0));
  return {
    startDate,
    endDate,
    daysInMonth: endDate.getUTCDate(),
  };
}

/**
 * Counts working days in a month under a 6-day work week (Mon–Sat working, Sun off).
 */
export function getWorkingDaysInMonth(year: number, month: number): number {
  const { daysInMonth } = getMonthBounds(year, month);
  let workingDays = 0;
  for (let day = 1; day <= daysInMonth; day++) {
    const dow = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
    if (dow !== 0) workingDays++;
  }
  return workingDays;
}

/**
 * Counts working days (Mon–Sat, Sun off) inclusively between startDate and endDate.
 */
export function getWorkingDaysInRange(startDate: Date, endDate: Date): number {
  const start = new Date(Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth(), startDate.getUTCDate()));
  const end = new Date(Date.UTC(endDate.getUTCFullYear(), endDate.getUTCMonth(), endDate.getUTCDate()));
  if (end < start) return 0;

  let count = 0;
  const cursor = new Date(start);
  while (cursor <= end) {
    if (cursor.getUTCDay() !== 0) {
      count++;
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return count;
}

/**
 * Returns the given date if it's Mon–Sat, or the next Monday if it falls on Sunday.
 */
export function getNextWorkingDay(date: Date): Date {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  if (d.getUTCDay() === 0) {
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return d;
}

export function isSunday(year: number, month: number, day: number): boolean {
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay() === 0;
}

export function formatShortDateUTC(date: Date | string): string {
  const d = new Date(date);
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}
