"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getSessionFromCookies } from "@/lib/auth/session";
import { logActivity } from "@/services/activity.service";
import {
  getCycleCode,
  getCycleName,
  getFirstWorkingDayOfMonth,
  getMonthBounds,
  getNextMonth,
  getWorkingDaysInMonth,
} from "@/lib/cycle-utils";

/**
 * Finds or creates a Cycle for (year, month) and backfills any unlinked tasks
 * whose scheduled_date falls within that month.
 */
export async function ensureCycleForMonth(year: number, month: number) {
  const { startDate, endDate } = getMonthBounds(year, month);
  const code = getCycleCode(year, month);

  let cycle = await prisma.cycle.findUnique({
    where: { year_month: { year, month } },
  });

  if (!cycle) {
    cycle = await prisma.cycle.create({
      data: {
        code,
        name: getCycleName(year, month),
        year,
        month,
        start_date: startDate,
        end_date: endDate,
        working_days: getWorkingDaysInMonth(year, month),
        status: "ACTIVE",
      },
    });
  }

  // Backfill any unlinked tasks whose scheduled_date falls in this month
  await prisma.task.updateMany({
    where: {
      cycle_id: null,
      scheduled_date: { gte: startDate, lte: endDate },
    },
    data: {
      cycle_id: cycle.id,
    },
  });

  return cycle;
}

export async function getActiveCycleSummaryAction() {
  const session = await getSessionFromCookies();
  if (!session) throw new Error("Not authenticated");

  // Prefer the oldest ACTIVE cycle (so an unclosed past month is surfaced first),
  // otherwise create/use the current calendar month.
  let activeCycle = await prisma.cycle.findFirst({
    where: { status: "ACTIVE" },
    orderBy: [{ year: "asc" }, { month: "asc" }],
  });

  if (!activeCycle) {
    const now = new Date();
    activeCycle = await ensureCycleForMonth(now.getUTCFullYear(), now.getUTCMonth() + 1);
  } else {
    await ensureCycleForMonth(activeCycle.year, activeCycle.month);
  }

  const cycleTasks = await prisma.task.findMany({
    where: {
      cycle_id: activeCycle.id,
      is_archived: false,
    },
    select: {
      id: true,
      status: true,
    },
  });

  const completedCount = cycleTasks.filter(
    (t) => t.status === "COMPLETED" || t.status === "RELEASED"
  ).length;
  const carryOverCount = cycleTasks.length - completedCount;

  return {
    cycle: activeCycle,
    counts: {
      total: cycleTasks.length,
      completedCount,
      carryOverCount,
    },
  };
}

export async function closeCycleAndCarryOverAction(cycleId: string) {
  const session = await getSessionFromCookies();
  if (!session) return { success: false, error: "Not authenticated" };

  if (session.user.role !== "MANAGER" && session.user.role !== "SCRUM_MASTER") {
    return {
      success: false,
      error: "Forbidden: Only Managers and Scrum Masters can close a monthly cycle",
    };
  }

  const cycle = await prisma.cycle.findUnique({ where: { id: cycleId } });
  if (!cycle) return { success: false, error: "Cycle not found" };
  if (cycle.status === "CLOSED") {
    return { success: false, error: "This cycle is already closed" };
  }

  const next = getNextMonth(cycle.year, cycle.month);
  const nextCycle = await ensureCycleForMonth(next.year, next.month);
  const nextFirstWorkingDay = getFirstWorkingDayOfMonth(next.year, next.month);
  const now = new Date();

  const result = await prisma.$transaction(async (tx) => {
    const tasks = await tx.task.findMany({
      where: {
        cycle_id: cycle.id,
        is_archived: false,
      },
      select: {
        id: true,
        task_code: true,
        status: true,
        origin_cycle_id: true,
      },
    });

    const doneIds = tasks
      .filter((t) => t.status === "COMPLETED" || t.status === "RELEASED")
      .map((t) => t.id);

    const unfinished = tasks.filter(
      (t) => t.status !== "COMPLETED" && t.status !== "RELEASED"
    );

    if (doneIds.length > 0) {
      await tx.task.updateMany({
        where: { id: { in: doneIds } },
        data: { is_archived: true },
      });
    }

    for (const task of unfinished) {
      await tx.task.update({
        where: { id: task.id },
        data: {
          cycle_id: nextCycle.id,
          origin_cycle_id: task.origin_cycle_id ?? cycle.id,
          is_carried_over: true,
          carry_over_count: { increment: 1 },
          carried_over_at: now,
          scheduled_date: nextFirstWorkingDay,
        },
      });
    }

    await tx.cycle.update({
      where: { id: cycle.id },
      data: {
        status: "CLOSED",
        closed_at: now,
        closed_by_id: session.user.id,
      },
    });

    await logActivity(tx, {
      userId: session.user.id,
      activityType: "CYCLE_CLOSED",
      description: `Closed cycle ${cycle.name}: archived ${doneIds.length} completed tasks and carried over ${unfinished.length} pending tasks to ${nextCycle.name}.`,
      previousValue: "ACTIVE",
      newValue: "CLOSED",
    });

    return {
      archivedCount: doneIds.length,
      carriedOverCount: unfinished.length,
    };
  });

  revalidatePath("/tasks");
  revalidatePath("/planning/monthly");
  revalidatePath("/planning/daily");
  revalidatePath("/dashboard");

  return {
    success: true,
    archivedCount: result.archivedCount,
    carriedOverCount: result.carriedOverCount,
    nextCycleName: nextCycle.name,
  };
}
