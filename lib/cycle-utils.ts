/**
 * Pure date and 6-day working-week utilities (Monday–Saturday working, Sunday off).
 */

export function getCycleCode(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

export function getCycleName(year: number, month: number): string {
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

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
 * Returns the first working day (Mon–Sat) of the given month.
 */
export function getFirstWorkingDayOfMonth(year: number, month: number): Date {
  const first = new Date(Date.UTC(year, month - 1, 1));
  if (first.getUTCDay() === 0) {
    return new Date(Date.UTC(year, month - 1, 2));
  }
  return first;
}

export function getNextMonth(year: number, month: number): { year: number; month: number } {
  return month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 };
}

export function isSunday(year: number, month: number, day: number): boolean {
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay() === 0;
}
