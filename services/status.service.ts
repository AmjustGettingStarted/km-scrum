"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getSessionFromCookies } from "@/lib/auth/session";
import { transitionStatusSchema, type TransitionStatusInput } from "@/lib/validations/task";
import type { TaskStatus } from "@prisma/client";

export async function transitionTaskStatusAction(input: TransitionStatusInput) {
  const session = await getSessionFromCookies();
  if (!session) throw new Error("Not authenticated");

  const parsed = transitionStatusSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Invalid input");
  }

  const { taskId, newStatus, reason } = parsed.data;

  const task = await prisma.task.findUnique({
    where: { id: taskId },
  });

  if (!task) throw new Error("Task not found");
  if (task.status === newStatus) {
    return { success: true, message: "Status already set" };
  }

  // RBAC Transition Checks
  if (session.user.role === "DEVELOPER") {
    // 1. Must be assigned to this developer
    if (task.assigned_to_id !== session.user.id) {
      throw new Error("Forbidden: You can only transition status of tasks assigned to you");
    }

    // 2. Developer must have at least 1 proof attachment to mark task as COMPLETED
    if (newStatus === "COMPLETED") {
      const attachmentCount = await prisma.attachment.count({
        where: { task_id: taskId },
      });
      if (attachmentCount === 0) {
        throw new Error("Proof upload is required before marking a task as Completed.");
      }
    }
  }

  // Atomic database transaction: Update Task + Insert TaskStatusHistory + Insert ActivityLog
  await prisma.$transaction(async (tx) => {
    await tx.task.update({
      where: { id: taskId },
      data: { status: newStatus },
    });

    await tx.taskStatusHistory.create({
      data: {
        task_id: taskId,
        previous_status: task.status,
        new_status: newStatus,
        changed_by_id: session.user.id,
        reason: reason,
      },
    });

    await tx.activityLog.create({
      data: {
        user_id: session.user.id,
        activity_type: "TASK_STATUS_CHANGED",
        task_id: taskId,
        description: `Changed status of ${task.task_code} from ${task.status.replace("_", " ")} to ${newStatus.replace("_", " ")}`,
        previous_value: task.status,
        new_value: newStatus,
        reason: reason,
      },
    });
  });

  revalidatePath(`/tasks/${taskId}`);
  revalidatePath("/tasks");
  revalidatePath("/dashboard");
  revalidatePath("/planning/daily");

  return { success: true };
}
