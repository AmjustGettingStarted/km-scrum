"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getSessionFromCookies } from "@/lib/auth/session";
import { logActivity } from "@/services/activity.service";
import { createNotification } from "@/services/notification.service";

async function canManageTaskInvites(
  userId: string,
  userRole: string,
  task: { assigned_to_id: string | null; project: { lead_id: string | null } | null }
): Promise<boolean> {
  if (userRole === "MANAGER" || userRole === "SCRUM_MASTER") return true;
  if (task.assigned_to_id === userId) return true;
  if (task.project?.lead_id === userId) return true;
  return false;
}

export async function inviteTaskCollaboratorAction(taskId: string, targetUserId: string) {
  const session = await getSessionFromCookies();
  if (!session) return { success: false, error: "Not authenticated" };

  const task = await prisma.task.findUnique({
    where: { id: taskId },
    include: { project: { select: { lead_id: true } } },
  });
  if (!task) return { success: false, error: "Task not found" };

  const allowed = await canManageTaskInvites(session.user.id, session.user.role, task);
  if (!allowed) {
    return {
      success: false,
      error: "Forbidden: Only Managers, Scrum Masters, Team Leads, or the Task Owner can invite collaborators",
    };
  }

  if (task.assigned_to_id === targetUserId) {
    return { success: false, error: "This user is already the Primary Owner of the task" };
  }

  const targetUser = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: { id: true, full_name: true, is_active: true },
  });
  if (!targetUser || !targetUser.is_active) {
    return { success: false, error: "Selected user is not active" };
  }

  const existing = await prisma.taskCollaborator.findUnique({
    where: { task_id_user_id: { task_id: taskId, user_id: targetUserId } },
  });
  if (existing?.status === "ACCEPTED") {
    return { success: false, error: `${targetUser.full_name} is already a collaborator on this task` };
  }
  if (existing?.status === "PENDING") {
    return { success: false, error: `${targetUser.full_name} already has a pending invite` };
  }

  await prisma.$transaction(async (tx) => {
    await tx.taskCollaborator.upsert({
      where: { task_id_user_id: { task_id: taskId, user_id: targetUserId } },
      update: {
        status: "PENDING",
        invited_by_id: session.user.id,
        responded_at: null,
      },
      create: {
        task_id: taskId,
        user_id: targetUserId,
        invited_by_id: session.user.id,
        status: "PENDING",
      },
    });

    await logActivity(tx, {
      userId: session.user.id,
      activityType: "INVITE_SENT",
      taskId,
      description: `Invited ${targetUser.full_name} to collaborate on ${task.task_code}: "${task.title}"`,
      newValue: targetUser.full_name,
    });
  });

  await createNotification(
    targetUserId,
    `Task Collaboration Invite: ${task.task_code}`,
    `${session.user.fullName} invited you to collaborate on "${task.title}".`,
    `/tasks/${taskId}`,
    "TASK_INVITE"
  );

  revalidatePath(`/tasks/${taskId}`);
  revalidatePath("/tasks");
  return { success: true };
}

export async function respondToTaskInviteAction(inviteId: string, accept: boolean) {
  const session = await getSessionFromCookies();
  if (!session) return { success: false, error: "Not authenticated" };

  const invite = await prisma.taskCollaborator.findUnique({
    where: { id: inviteId },
    include: {
      task: {
        select: {
          id: true,
          task_code: true,
          title: true,
          description: true,
          project_id: true,
          priority: true,
          scheduled_date: true,
          due_date: true,
          cycle_id: true,
        },
      },
    },
  });
  if (!invite) return { success: false, error: "Invite not found" };
  if (invite.user_id !== session.user.id) {
    return { success: false, error: "Forbidden: This invite is not for you" };
  }
  if (invite.status !== "PENDING") {
    return { success: false, error: "This invite has already been responded to" };
  }

  const nextStatus = accept ? "ACCEPTED" : "DECLINED";

  const createdCopy = await prisma.$transaction(async (tx) => {
    let newTask: { id: string; task_code: string } | null = null;

    if (accept) {
      const [taskCount, maxTask] = await Promise.all([
        tx.task.count(),
        tx.task.findFirst({
          orderBy: { order_index: "desc" },
          select: { order_index: true },
        }),
      ]);
      const newTaskCode = `KM-${101 + taskCount}`;
      const newOrderIndex = maxTask ? (maxTask.order_index ?? 0) + 1000.0 : 1000.0;

      newTask = await tx.task.create({
        data: {
          task_code: newTaskCode,
          title: invite.task.title,
          description: invite.task.description,
          project_id: invite.task.project_id,
          assigned_to_id: session.user.id,
          created_by_id: invite.invited_by_id,
          priority: invite.task.priority,
          status: "TO_DO",
          scheduled_date: invite.task.scheduled_date,
          due_date: invite.task.due_date,
          order_index: newOrderIndex,
          cycle_id: invite.task.cycle_id,
          parent_task_id: invite.task.id,
        },
        select: { id: true, task_code: true },
      });

      await logActivity(tx, {
        userId: session.user.id,
        activityType: "TASK_CREATED",
        taskId: newTask.id,
        description: `Created individual task ${newTaskCode} from ${invite.task.task_code} invite`,
        newValue: newTaskCode,
      });
    }

    await tx.taskCollaborator.update({
      where: { id: inviteId },
      data: {
        status: nextStatus,
        responded_at: new Date(),
        ...(newTask ? { cloned_task_id: newTask.id } : {}),
      },
    });

    await logActivity(tx, {
      userId: session.user.id,
      activityType: accept ? "INVITE_ACCEPTED" : "INVITE_DECLINED",
      taskId: invite.task_id,
      description: newTask
        ? `${session.user.fullName} accepted invite for ${invite.task.task_code} → created ${newTask.task_code}`
        : `${session.user.fullName} declined invite for ${invite.task.task_code}`,
      previousValue: "PENDING",
      newValue: newTask ? newTask.task_code : nextStatus,
    });

    return newTask;
  });

  await createNotification(
    invite.invited_by_id,
    `Task Invite ${accept ? "Accepted" : "Declined"}`,
    createdCopy
      ? `${session.user.fullName} accepted your invite for ${invite.task.task_code} (new ticket: ${createdCopy.task_code}).`
      : `${session.user.fullName} declined your invite for ${invite.task.task_code}.`,
    createdCopy ? `/tasks/${createdCopy.id}` : `/tasks/${invite.task_id}`,
    "SYSTEM"
  );

  revalidatePath(`/tasks/${invite.task_id}`);
  if (createdCopy) revalidatePath(`/tasks/${createdCopy.id}`);
  revalidatePath("/tasks");
  revalidatePath("/planning/daily");
  return { success: true, clonedTaskId: createdCopy?.id ?? null };
}

export async function removeTaskCollaboratorAction(collaboratorId: string) {
  const session = await getSessionFromCookies();
  if (!session) return { success: false, error: "Not authenticated" };

  const collab = await prisma.taskCollaborator.findUnique({
    where: { id: collaboratorId },
    include: {
      user: { select: { full_name: true } },
      task: {
        select: {
          id: true,
          task_code: true,
          assigned_to_id: true,
          project: { select: { lead_id: true } },
        },
      },
    },
  });
  if (!collab) return { success: false, error: "Collaborator record not found" };

  const isSelf = collab.user_id === session.user.id;
  const canManage = await canManageTaskInvites(session.user.id, session.user.role, collab.task);
  if (!isSelf && !canManage) {
    return { success: false, error: "Forbidden: Cannot remove this collaborator" };
  }

  await prisma.$transaction(async (tx) => {
    await tx.taskCollaborator.delete({ where: { id: collaboratorId } });

    await logActivity(tx, {
      userId: session.user.id,
      activityType: "COLLABORATOR_REMOVED",
      taskId: collab.task.id,
      description: `Removed ${collab.user.full_name} from ${collab.task.task_code} (${collab.status === "PENDING" ? "invite revoked" : "collaborator removed"})`,
      previousValue: collab.user.full_name,
    });
  });

  revalidatePath(`/tasks/${collab.task.id}`);
  revalidatePath("/tasks");
  revalidatePath("/planning/daily");
  return { success: true };
}

export async function inviteProjectMemberAction(projectId: string, targetUserId: string) {
  const session = await getSessionFromCookies();
  if (!session) return { success: false, error: "Not authenticated" };

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: { members: { select: { user_id: true } } },
  });
  if (!project) return { success: false, error: "Project not found" };

  const canManage =
    session.user.role === "MANAGER" ||
    session.user.role === "SCRUM_MASTER" ||
    project.lead_id === session.user.id;
  if (!canManage) {
    return { success: false, error: "Forbidden: Only Managers, Scrum Masters, or the Project Lead can invite members" };
  }

  if (project.members.some((m) => m.user_id === targetUserId)) {
    return { success: false, error: "User is already a member of this project" };
  }

  const existingInvite = await prisma.projectInvite.findUnique({
    where: { project_id_user_id: { project_id: projectId, user_id: targetUserId } },
  });
  if (existingInvite?.status === "PENDING") {
    return { success: false, error: "User already has a pending invite to this project" };
  }

  const targetUser = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: { id: true, full_name: true, is_active: true },
  });
  if (!targetUser || !targetUser.is_active) {
    return { success: false, error: "Selected user is not active" };
  }

  await prisma.$transaction(async (tx) => {
    await tx.projectInvite.upsert({
      where: { project_id_user_id: { project_id: projectId, user_id: targetUserId } },
      update: {
        status: "PENDING",
        invited_by_id: session.user.id,
        responded_at: null,
      },
      create: {
        project_id: projectId,
        user_id: targetUserId,
        invited_by_id: session.user.id,
        status: "PENDING",
      },
    });

    await logActivity(tx, {
      userId: session.user.id,
      activityType: "INVITE_SENT",
      description: `Invited ${targetUser.full_name} to join project ${project.code} (${project.name})`,
      newValue: targetUser.full_name,
    });
  });

  await createNotification(
    targetUserId,
    `Project Invite: ${project.name}`,
    `${session.user.fullName} invited you to join project ${project.name} (${project.code}).`,
    "/projects",
    "PROJECT_INVITE"
  );

  revalidatePath("/projects");
  revalidatePath(`/projects/${projectId}`);
  return { success: true };
}

export async function respondToProjectInviteAction(inviteId: string, accept: boolean) {
  const session = await getSessionFromCookies();
  if (!session) return { success: false, error: "Not authenticated" };

  const invite = await prisma.projectInvite.findUnique({
    where: { id: inviteId },
    include: { project: { select: { id: true, code: true, name: true } } },
  });
  if (!invite) return { success: false, error: "Project invite not found" };
  if (invite.user_id !== session.user.id) {
    return { success: false, error: "Forbidden: This invite is not for you" };
  }
  if (invite.status !== "PENDING") {
    return { success: false, error: "This invite has already been responded to" };
  }

  const nextStatus = accept ? "ACCEPTED" : "DECLINED";

  await prisma.$transaction(async (tx) => {
    await tx.projectInvite.update({
      where: { id: inviteId },
      data: { status: nextStatus, responded_at: new Date() },
    });

    if (accept) {
      await tx.projectMember.upsert({
        where: {
          project_id_user_id: {
            project_id: invite.project_id,
            user_id: session.user.id,
          },
        },
        update: {},
        create: {
          project_id: invite.project_id,
          user_id: session.user.id,
        },
      });
    }

    await logActivity(tx, {
      userId: session.user.id,
      activityType: accept ? "INVITE_ACCEPTED" : "INVITE_DECLINED",
      description: `${session.user.fullName} ${accept ? "accepted" : "declined"} invite to project ${invite.project.code} (${invite.project.name})`,
      previousValue: "PENDING",
      newValue: nextStatus,
    });
  });

  await createNotification(
    invite.invited_by_id,
    `Project Invite ${accept ? "Accepted" : "Declined"}`,
    `${session.user.fullName} ${accept ? "joined" : "declined"} project ${invite.project.name}.`,
    "/projects",
    "SYSTEM"
  );

  revalidatePath("/projects");
  revalidatePath(`/projects/${invite.project.id}`);
  return { success: true };
}

export async function revokeProjectInviteAction(inviteId: string) {
  const session = await getSessionFromCookies();
  if (!session) return { success: false, error: "Not authenticated" };

  const invite = await prisma.projectInvite.findUnique({
    where: { id: inviteId },
    include: {
      user: { select: { full_name: true } },
      project: { select: { id: true, code: true, lead_id: true } },
    },
  });
  if (!invite) return { success: false, error: "Invite not found" };

  const canManage =
    session.user.role === "MANAGER" ||
    session.user.role === "SCRUM_MASTER" ||
    invite.project.lead_id === session.user.id;
  if (!canManage) return { success: false, error: "Forbidden" };

  await prisma.projectInvite.delete({ where: { id: inviteId } });
  revalidatePath("/projects");
  revalidatePath(`/projects/${invite.project.id}`);
  return { success: true };
}

export async function getWorkspaceMembersForInviteAction() {
  const session = await getSessionFromCookies();
  if (!session) return [];

  return prisma.user.findMany({
    where: { is_active: true },
    select: {
      id: true,
      username: true,
      full_name: true,
      role: true,
      is_active: true,
    },
    orderBy: { full_name: "asc" },
  });
}

export async function getMyPendingInvitesAction() {
  const session = await getSessionFromCookies();
  if (!session) return { taskInvites: [], projectInvites: [] };
  if (!prisma.taskCollaborator || !prisma.projectInvite) {
    return { taskInvites: [], projectInvites: [] };
  }

  const [taskInvites, projectInvites] = await Promise.all([
    prisma.taskCollaborator.findMany({
      where: { user_id: session.user.id, status: "PENDING" },
      include: {
        task: { select: { id: true, task_code: true, title: true } },
        invited_by: { select: { full_name: true } },
      },
      orderBy: { created_at: "desc" },
    }),
    prisma.projectInvite.findMany({
      where: { user_id: session.user.id, status: "PENDING" },
      include: {
        project: { select: { id: true, code: true, name: true, color: true } },
        invited_by: { select: { full_name: true } },
      },
      orderBy: { created_at: "desc" },
    }),
  ]);

  return { taskInvites, projectInvites };
}
