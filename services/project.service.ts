"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getSessionFromCookies } from "@/lib/auth/session";
import { logActivity } from "@/services/activity.service";
import { pickNextUnusedColor } from "@/lib/project-colors";

export async function getProjectOptionsAction() {
  const session = await getSessionFromCookies();
  if (!session) throw new Error("Not authenticated");

  const whereClause =
    session.user.role === "DEVELOPER"
      ? {
          is_active: true,
          OR: [
            { lead_id: session.user.id },
            { members: { some: { user_id: session.user.id } } },
          ],
        }
      : { is_active: true };

  return prisma.project.findMany({
    where: whereClause,
    select: {
      id: true,
      code: true,
      name: true,
      color: true,
    },
    orderBy: { name: "asc" },
  });
}

export async function getProjectsAction() {
  const session = await getSessionFromCookies();
  if (!session) throw new Error("Not authenticated");

  const whereClause =
    session.user.role === "DEVELOPER"
      ? {
          is_active: true,
          OR: [
            { lead_id: session.user.id },
            { members: { some: { user_id: session.user.id } } },
          ],
        }
      : { is_active: true };

  return prisma.project.findMany({
    where: whereClause,
    include: {
      lead: {
        select: { id: true, full_name: true, username: true },
      },
      members: {
        include: {
          user: {
            select: { id: true, full_name: true, username: true, role: true },
          },
        },
        orderBy: { created_at: "asc" },
      },
      invites: {
        where: { status: "PENDING" },
        include: {
          user: {
            select: { id: true, full_name: true, username: true, role: true },
          },
        },
        orderBy: { created_at: "desc" },
      },
      tasks: {
        where: { is_archived: false },
        select: {
          id: true,
          task_code: true,
          title: true,
          status: true,
          priority: true,
          assigned_to_id: true,
          assigned_to: {
            select: { id: true, full_name: true, username: true },
          },
        },
        orderBy: { updated_at: "desc" },
      },
    },
    orderBy: { created_at: "desc" },
  });
}

export async function createProjectAction(input: {
  name: string;
  description?: string;
  color?: string;
  leadId?: string | null;
  memberIds?: string[];
}) {
  const session = await getSessionFromCookies();
  if (!session) return { success: false, error: "Not authenticated" };

  if (session.user.role !== "MANAGER" && session.user.role !== "SCRUM_MASTER") {
    return {
      success: false,
      error: "Forbidden: Only Managers and Scrum Masters can create projects",
    };
  }

  const trimmedName = input.name.trim();
  if (trimmedName.length < 2) {
    return { success: false, error: "Project name must be at least 2 characters" };
  }

  const existingProjects = await prisma.project.findMany({
    select: { color: true },
  });
  const usedColors = existingProjects.map((p) => p.color.toUpperCase());

  const chosenColor = input.color?.trim() || pickNextUnusedColor(usedColors);

  const memberSet = new Set(input.memberIds ?? []);
  if (input.leadId) {
    memberSet.add(input.leadId);
  }

  const projectCount = await prisma.project.count();
  const code = `PRJ-${101 + projectCount}`;

  const created = await prisma.$transaction(async (tx) => {
    const project = await tx.project.create({
      data: {
        code,
        name: trimmedName,
        description: input.description?.trim() || null,
        color: chosenColor,
        lead_id: input.leadId || null,
        created_by_id: session.user.id,
        members: {
          create: Array.from(memberSet).map((userId) => ({
            user_id: userId,
          })),
        },
      },
    });

    await logActivity(tx, {
      userId: session.user.id,
      activityType: "PROJECT_CREATED",
      description: `Created project ${code}: "${trimmedName}"`,
      newValue: code,
    });

    return project;
  });

  revalidatePath("/projects");
  revalidatePath("/tasks");

  return { success: true, project: created };
}

export async function updateProjectTeamAction(input: {
  projectId: string;
  leadId?: string | null;
  memberIds: string[];
}) {
  const session = await getSessionFromCookies();
  if (!session) return { success: false, error: "Not authenticated" };

  if (session.user.role !== "MANAGER" && session.user.role !== "SCRUM_MASTER") {
    return {
      success: false,
      error: "Forbidden: Only Managers and Scrum Masters can update project teams",
    };
  }

  const project = await prisma.project.findUnique({
    where: { id: input.projectId },
    select: { id: true, code: true, name: true },
  });
  if (!project) return { success: false, error: "Project not found" };

  const memberSet = new Set(input.memberIds);
  if (input.leadId) {
    memberSet.add(input.leadId);
  }

  await prisma.$transaction(async (tx) => {
    await tx.project.update({
      where: { id: input.projectId },
      data: {
        lead_id: input.leadId || null,
      },
    });

    await tx.projectMember.deleteMany({
      where: { project_id: input.projectId },
    });

    if (memberSet.size > 0) {
      await tx.projectMember.createMany({
        data: Array.from(memberSet).map((userId) => ({
          project_id: input.projectId,
          user_id: userId,
        })),
      });
    }

    await logActivity(tx, {
      userId: session.user.id,
      activityType: "PROJECT_UPDATED",
      description: `Updated team & lead for project ${project.code} (${project.name})`,
    });
  });

  revalidatePath("/projects");
  revalidatePath("/tasks");

  return { success: true };
}
