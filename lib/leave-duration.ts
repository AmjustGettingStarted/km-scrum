export type LeaveDayPart = "FULL" | "FIRST_HALF" | "SECOND_HALF";

export function isLeaveCountingDay(date: Date) {
  return date.getUTCDay() !== 0;
}

function parseDateOnly(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
    ? date
    : null;
}

export function calculateLeaveDurationDays(
  startDate: string,
  endDate: string,
  startDayPart: LeaveDayPart = "FULL",
  endDayPart: LeaveDayPart = "FULL"
) {
  const start = parseDateOnly(startDate);
  const end = parseDateOnly(endDate);
  if (!start || !end || end < start) return 0;

  let leaveDays = 0;
  for (const date = new Date(start); date <= end; date.setUTCDate(date.getUTCDate() + 1)) {
    if (isLeaveCountingDay(date)) leaveDays += 1;
  }

  if (startDate === endDate) {
    return leaveDays - (startDayPart === "FULL" ? 0 : 0.5);
  }

  if (startDayPart !== "FULL" && isLeaveCountingDay(start)) leaveDays -= 0.5;
  if (endDayPart !== "FULL" && isLeaveCountingDay(end)) leaveDays -= 0.5;
  return leaveDays;
}

export function formatLeaveDuration(days: number) {
  const value = Number.isInteger(days) ? String(days) : days.toFixed(1);
  return `${value} ${days === 1 || days === 0.5 ? "day" : "days"}`;
}

export function leaveDayPartForDate(
  date: string,
  startDate: string,
  endDate: string,
  startDayPart: LeaveDayPart | null,
  endDayPart: LeaveDayPart | null
): LeaveDayPart {
  if (date === startDate && date === endDate) return startDayPart ?? "FULL";
  if (date === startDate) return startDayPart ?? "FULL";
  if (date === endDate) return endDayPart ?? "FULL";
  return "FULL";
}
