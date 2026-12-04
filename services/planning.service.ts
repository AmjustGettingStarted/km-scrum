"use server";

import { prisma } from "@/lib/prisma";
import { getSessionFromCookies } from "@/lib/auth/session";
import { getMonthBounds, getWorkingDaysInMonth } from "@/lib/cycle-utils";
import { leaveDayPartForDate, type LeaveDayPart } from "@/lib/leave-duration";
import type { Prisma, TaskPriority, TaskStatus } from "@prisma/client";

export interface DeveloperWorkloadItem {
  developer: {
    id: string;
    username: string;
    full_name: string;
  };
  tasks: {
    id: string;
    task_code: string;
    title: string;
    description: string;
    priority: TaskPriority;
    status: TaskStatus;
    due_date: Date | null;
    isOverdue: boolean;
  }[];
  totalTasks: number;
  completedTasks: number;
  inProgressTasks: number;
  pendingTasks: number;
  testingTasks: number;
  isOverloaded: boolean;
  hasNoTasks: boolean;
  isOnLeave: boolean;
  leaveFraction: number;
  leaveType?: string | null;
}

export async function getDailyPlanningDataAction(dateStr?: string) {
  const session = await getSessionFromCookies();
  if (!session) throw new Error("Not authenticated");

  const targetDateStr = dateStr || new Date().toISOString().split("T")[0];
  const targetDate = new Date(targetDateStr);

  const now = new Date();

  // If DEVELOPER: only return developer's own tasks for that date
  if (session.user.role === "DEVELOPER") {
    const tasks = await prisma.task.findMany({
      where: {
        assigned_to_id: session.user.id,
        scheduled_date: targetDate,
        is_archived: false,
      },
      include: {
        created_by: { select: { full_name: true } },
      },
      orderBy: { priority: "asc" },
    });

    const tasksWithOverdue = tasks.map((t) => ({
      ...t,
      isOverdue:
        Boolean(t.due_date && t.due_date < now && t.status !== "COMPLETED" && t.status !== "RELEASED"),
    }));

    return {
      role: "DEVELOPER" as const,
      selectedDate: targetDateStr,
      tasks: tasksWithOverdue,
      metrics: {
        total: tasks.length,
        completed: tasks.filter((t) => t.status === "COMPLETED" || t.status === "RELEASED").length,
        inProgress: tasks.filter((t) => t.status === "IN_PROGRESS").length,
        pending: tasks.filter((t) => t.status === "PENDING").length,
        testing: tasks.filter((t) => t.status === "TESTING").length,
        overdue: tasksWithOverdue.filter((t) => t.isOverdue).length,
      },
    };
  }

  // If SCRUM_MASTER or MANAGER: return team-wide breakdown by developer
  const [activeDevelopers, scheduledTasks, approvedLeaves] = await Promise.all([
    prisma.user.findMany({
      where: { role: "DEVELOPER", is_active: true },
      select: { id: true, username: true, full_name: true },
      orderBy: { full_name: "asc" },
    }),
    prisma.task.findMany({
      where: {
        scheduled_date: targetDate,
        is_archived: false,
      },
      include: {
        assigned_to: { select: { id: true, username: true, full_name: true } },
      },
      orderBy: { priority: "asc" },
    }),
    prisma.request.findMany({
      where: {
        category: "LEAVE",
        status: "APPROVED",
        start_date: { lte: targetDate },
        end_date: { gte: targetDate },
      },
      select: {
        user_id: true,
        leave_type: true,
        start_date: true,
        end_date: true,
        start_day_part: true,
        end_day_part: true,
      },
    }),
  ]);

  const workloadByDeveloper: DeveloperWorkloadItem[] = activeDevelopers.map((dev) => {
    const devTasks = scheduledTasks.filter((t) => t.assigned_to_id === dev.id);
    const devLeaves = approvedLeaves.filter((leave) => leave.user_id === dev.id);
    const leaveParts = devLeaves.map((leave) =>
      leaveDayPartForDate(
        targetDateStr,
        leave.start_date!.toISOString().slice(0, 10),
        leave.end_date!.toISOString().slice(0, 10),
        leave.start_day_part as LeaveDayPart | null,
        leave.end_day_part as LeaveDayPart | null
      )
    );
    const leaveFraction = leaveParts.includes("FULL")
      ? 1
      : leaveParts.includes("FIRST_HALF") && leaveParts.includes("SECOND_HALF")
      ? 1
      : leaveParts.length > 0
      ? 0.5
      : 0;
    const leave = devLeaves[0];

    const devTasksWithOverdue = devTasks.map((t) => ({
      id: t.id,
      task_code: t.task_code,
      title: t.title,
      description: t.description,
      priority: t.priority,
      status: t.status,
      due_date: t.due_date,
      isOverdue: Boolean(
        t.due_date && t.due_date < now && t.status !== "COMPLETED" && t.status !== "RELEASED"
      ),
    }));

    const total = devTasks.length;
    const completed = devTasks.filter((t) => t.status === "COMPLETED" || t.status === "RELEASED").length;
    const inProgress = devTasks.filter((t) => t.status === "IN_PROGRESS").length;
    const pending = devTasks.filter((t) => t.status === "PENDING").length;
    const testing = devTasks.filter((t) => t.status === "TESTING").length;

    return {
      developer: dev,
      tasks: devTasksWithOverdue,
      totalTasks: total,
      completedTasks: completed,
      inProgressTasks: inProgress,
      pendingTasks: pending,
      testingTasks: testing,
      isOverloaded: total >= 5,
      hasNoTasks: total === 0,
      isOnLeave: leaveFraction === 1,
      leaveFraction,
      leaveType: leave?.leave_type ?? null,
    };
  });

  const unassignedTasks = scheduledTasks.filter((t) => !t.assigned_to_id);

  return {
    role: session.user.role as "MANAGER" | "SCRUM_MASTER",
    selectedDate: targetDateStr,
    developerWorkload: workloadByDeveloper,
    unassignedTasks,
    summary: {
      totalDevelopers: activeDevelopers.length,
      unassignedDevsCount: workloadByDeveloper.filter((w) => w.hasNoTasks).length,
      overloadedDevsCount: workloadByDeveloper.filter((w) => w.isOverloaded).length,
      totalScheduledTasks: scheduledTasks.length,
    },
  };
}

export interface DayTaskBreakdown {
  total: number;
  completed: number;
  pending: number;
  carriedOver: number;
}

export async function getMonthlyPlanningDataAction(year: number, month: number) {
  const session = await getSessionFromCookies();
  if (!session) throw new Error("Not authenticated");

  const { startDate, endDate, daysInMonth } = getMonthBounds(year, month);
  const workingDays = getWorkingDaysInMonth(year, month);
  // Mon=0 .. Sun=6
  const firstDayOffset = (startDate.getUTCDay() + 6) % 7;

  const cycles = await prisma.cycle.findMany({
    where: {
      start_date: { lte: endDate },
      end_date: { gte: startDate },
    },
    select: {
      id: true,
      name: true,
      status: true,
      start_date: true,
      end_date: true,
      working_days: true,
      closed_at: true,
    },
    orderBy: { start_date: "asc" },
  });

  const cycleIds = cycles.map((c) => c.id);
  const dateOrCycleFilter: Prisma.TaskWhereInput[] = [
    { scheduled_date: { gte: startDate, lte: endDate } },
  ];
  if (cycleIds.length > 0) {
    dateOrCycleFilter.push({ cycle_id: { in: cycleIds } });
    dateOrCycleFilter.push({ origin_cycle_id: { in: cycleIds } });
  }

  const whereClause: Prisma.TaskWhereInput = {
    OR: dateOrCycleFilter,
    ...(session.user.role === "DEVELOPER" ? { assigned_to_id: session.user.id } : {}),
  };

  // Include archived tasks so closed-cycle history is preserved in the monthly calendar
  const tasks = await prisma.task.findMany({
    where: whereClause,
    select: {
      id: true,
      task_code: true,
      title: true,
      scheduled_date: true,
      status: true,
      priority: true,
      is_archived: true,
      cycle_id: true,
      origin_cycle_id: true,
      is_carried_over: true,
      carry_over_count: true,
      assigned_to: {
        select: { full_name: true },
      },
    },
    orderBy: [{ scheduled_date: "asc" }, { created_at: "desc" }],
  });

  const dayBreakdown: Record<number, DayTaskBreakdown> = {};
  let completedTasks = 0;
  let pendingTasks = 0;
  let carriedOverInTasks = 0;
  const carriedOverOutList: {
    id: string;
    task_code: string;
    title: string;
    status: TaskStatus;
    priority: TaskPriority;
    assigneeName: string | null;
  }[] = [];

  for (const t of tasks) {
    const isCarriedOutFromThisCycle = Boolean(
      t.origin_cycle_id &&
        cycleIds.includes(t.origin_cycle_id) &&
        (!t.cycle_id || !cycleIds.includes(t.cycle_id))
    );

    if (isCarriedOutFromThisCycle) {
      carriedOverOutList.push({
        id: t.id,
        task_code: t.task_code,
        title: t.title,
        status: t.status,
        priority: t.priority,
        assigneeName: t.assigned_to?.full_name ?? null,
      });
      continue;
    }

    const sched = new Date(t.scheduled_date);
    const inThisMonth = sched >= startDate && sched <= endDate;
    const day = inThisMonth ? sched.getUTCDate() : 1;

    if (!dayBreakdown[day]) {
      dayBreakdown[day] = { total: 0, completed: 0, pending: 0, carriedOver: 0 };
    }

    dayBreakdown[day].total += 1;

    const isDone = t.status === "COMPLETED" || t.status === "RELEASED";
    if (isDone) {
      dayBreakdown[day].completed += 1;
      completedTasks += 1;
    } else {
      dayBreakdown[day].pending += 1;
      pendingTasks += 1;
    }

    if (t.is_carried_over) {
      dayBreakdown[day].carriedOver += 1;
      carriedOverInTasks += 1;
    }
  }

  return {
    year,
    month,
    daysInMonth,
    firstDayOffset,
    workingDays,
    cycles,
    dayBreakdown,
    totalTasks: completedTasks + pendingTasks,
    summary: {
      completedTasks,
      pendingTasks,
      carriedOverInTasks,
      carriedOverOutTasks: carriedOverOutList.length,
    },
    carriedOverOutList,
  };
}
