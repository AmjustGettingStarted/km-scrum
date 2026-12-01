"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getSessionFromCookies } from "@/lib/auth/session";
import { logActivity } from "@/services/activity.service";
import { getNextWorkingDay, getWorkingDaysInRange } from "@/lib/cycle-utils";

export async function getActiveCycleSummaryAction() {
  const session = await getSessionFromCookies();
  if (!session) throw new Error("Not authenticated");

  const activeCycle = await prisma.cycle.findFirst({
    where: { status: "ACTIVE" },
    orderBy: { created_at: "desc" },
  });

  if (!activeCycle) {
    const openBoardTasksCount = await prisma.task.count({
      where: {
        is_archived: false,
        status: { notIn: ["COMPLETED", "RELEASED"] },
      },
    });
    return {
      cycle: null,
      openBoardTasksCount,
      counts: {
        total: 0,
        completedCount: 0,
        carryOverCount: 0,
      },
    };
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
    openBoardTasksCount: 0,
    counts: {
      total: cycleTasks.length,
      completedCount,
      carryOverCount,
    },
  };
}

export async function startCycleAction(input: {
  name: string;
  startDate: string;
  endDate: string;
  includeOpenTasks?: boolean;
}) {
  const session = await getSessionFromCookies();
  if (!session) return { success: false, error: "Not authenticated" };

  if (session.user.role !== "MANAGER" && session.user.role !== "SCRUM_MASTER") {
    return {
      success: false,
      error: "Forbidden: Only Managers and Scrum Masters can start a cycle",
    };
  }

  const existingActive = await prisma.cycle.findFirst({
    where: { status: "ACTIVE" },
    select: { id: true, name: true },
  });
  if (existingActive) {
    return {
      success: false,
      error: `Cycle "${existingActive.name}" is still active. Close it before starting a new one.`,
    };
  }

  const trimmedName = input.name.trim();
  if (!trimmedName) {
    return { success: false, error: "Cycle name is required" };
  }

  const start = new Date(input.startDate);
  const end = new Date(input.endDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return { success: false, error: "End date must be on or after start date" };
  }

  const workingDays = getWorkingDaysInRange(start, end);
  if (workingDays === 0) {
    return { success: false, error: "Selected range has 0 working days (Mon–Sat)" };
  }

  const cycleCount = await prisma.cycle.count();
  const code = `CYC-${101 + cycleCount}`;

  const created = await prisma.$transaction(async (tx) => {
    const cycle = await tx.cycle.create({
      data: {
        code,
        name: trimmedName,
        start_date: start,
        end_date: end,
        working_days: workingDays,
        status: "ACTIVE",
      },
    });

    if (input.includeOpenTasks) {
      await tx.task.updateMany({
        where: {
          is_archived: false,
          cycle_id: null,
          status: { notIn: ["COMPLETED", "RELEASED"] },
        },
        data: {
          cycle_id: cycle.id,
        },
      });
    }

    await logActivity(tx, {
      userId: session.user.id,
      activityType: "CYCLE_STARTED",
      description: `Started cycle ${cycle.name} (${workingDays} working days, Mon–Sat).`,
      newValue: code,
    });

    return cycle;
  });

  revalidatePath("/tasks");
  revalidatePath("/planning/monthly");
  revalidatePath("/dashboard");

  return { success: true, cycle: created };
}

export async function closeCycleAndCarryOverAction(input: {
  cycleId: string;
  startNextCycle?: boolean;
  nextName?: string;
  nextStartDate?: string;
  nextEndDate?: string;
}) {
  const session = await getSessionFromCookies();
  if (!session) return { success: false, error: "Not authenticated" };

  if (session.user.role !== "MANAGER" && session.user.role !== "SCRUM_MASTER") {
    return {
      success: false,
      error: "Forbidden: Only Managers and Scrum Masters can close a cycle",
    };
  }

  const cycle = await prisma.cycle.findUnique({ where: { id: input.cycleId } });
  if (!cycle) return { success: false, error: "Cycle not found" };
  if (cycle.status === "CLOSED") {
    return { success: false, error: "This cycle is already closed" };
  }

  let nextStart: Date | null = null;
  let nextEnd: Date | null = null;
  let nextWorkingDays = 0;

  if (input.startNextCycle) {
    if (!input.nextName?.trim() || !input.nextStartDate || !input.nextEndDate) {
      return { success: false, error: "Next cycle name and dates are required" };
    }
    nextStart = new Date(input.nextStartDate);
    nextEnd = new Date(input.nextEndDate);
    if (Number.isNaN(nextStart.getTime()) || Number.isNaN(nextEnd.getTime()) || nextEnd < nextStart) {
      return { success: false, error: "Next cycle end date must be on or after start date" };
    }
    nextWorkingDays = getWorkingDaysInRange(nextStart, nextEnd);
    if (nextWorkingDays === 0) {
      return { success: false, error: "Next cycle must include at least 1 working day (Mon–Sat)" };
    }
  }

  const now = new Date();
  const cycleCount = await prisma.cycle.count();

  const result = await prisma.$transaction(async (tx) => {
    let nextCycle: { id: string; name: string } | null = null;
    if (input.startNextCycle && nextStart && nextEnd) {
      nextCycle = await tx.cycle.create({
        data: {
          code: `CYC-${101 + cycleCount}`,
          name: input.nextName!.trim(),
          start_date: nextStart,
          end_date: nextEnd,
          working_days: nextWorkingDays,
          status: "ACTIVE",
        },
        select: { id: true, name: true },
      });
    }

    const tasks = await tx.task.findMany({
      where: {
        cycle_id: cycle.id,
        is_archived: false,
      },
      select: {
        id: true,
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

    const carryOverDate = nextStart ? getNextWorkingDay(nextStart) : undefined;

    for (const task of unfinished) {
      await tx.task.update({
        where: { id: task.id },
        data: {
          cycle_id: nextCycle ? nextCycle.id : null,
          origin_cycle_id: task.origin_cycle_id ?? cycle.id,
          is_carried_over: true,
          carry_over_count: { increment: 1 },
          carried_over_at: now,
          ...(carryOverDate ? { scheduled_date: carryOverDate } : {}),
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
      description: `Closed cycle ${cycle.name}: archived ${doneIds.length} completed tasks and carried over ${unfinished.length} pending tasks${nextCycle ? ` to ${nextCycle.name}` : ""}.`,
      previousValue: "ACTIVE",
      newValue: "CLOSED",
    });

    return {
      archivedCount: doneIds.length,
      carriedOverCount: unfinished.length,
      nextCycleName: nextCycle?.name ?? null,
    };
  });

  revalidatePath("/tasks");
  revalidatePath("/planning/monthly");
  revalidatePath("/planning/daily");
  revalidatePath("/dashboard");

  return {
    success: true,
    ...result,
  };
}
