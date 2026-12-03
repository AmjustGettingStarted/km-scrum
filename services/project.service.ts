"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getSessionFromCookies } from "@/lib/auth/session";
import { logActivity } from "@/services/activity.service";
import { pickNextUnusedColor } from "@/lib/project-colors";
import { decryptProjectCredentials, encryptProjectCredentials } from "@/lib/project-credentials";
import { deleteProjectResourceSchema, projectResourceUrlSchema } from "@/lib/validations/request";
import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { r2, R2_BUCKET_NAME } from "@/lib/r2";
import type { UserRole } from "@prisma/client";

async function getProjectResourceAccess(projectId: string, userId: string, role: UserRole) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: {
      id: true,
      code: true,
      name: true,
      lead_id: true,
      is_active: true,
      members: { select: { user_id: true } },
    },
  });
  if (!project || !project.is_active) return null;

  const isMember = project.members.some((member) => member.user_id === userId);
  const isLead = project.lead_id === userId;
  const isWorkspaceManager = role === "MANAGER" || role === "SCRUM_MASTER";
  if (role === "DEVELOPER" && !isMember && !isLead) return null;

  return {
    project,
    isMember: isMember || isLead,
    isPrivileged: isWorkspaceManager || isLead,
    isWorkspaceManager,
  };
}

function canManageResource(
  environment: "MAIN" | "TEST",
  createdById: string,
  userId: string,
  role: UserRole,
  isPrivileged: boolean
) {
  if (isPrivileged) return true;
  return role === "DEVELOPER" && environment === "TEST" && createdById === userId;
}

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
  const todayDate = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);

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
        where: { is_archived: false, scheduled_date: todayDate },
        select: {
          id: true,
          task_code: true,
          title: true,
          status: true,
          priority: true,
          scheduled_date: true,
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

export async function getProjectDetailsAction(projectId: string) {
  const session = await getSessionFromCookies();
  if (!session) throw new Error("Not authenticated");

  const access = await getProjectResourceAccess(projectId, session.user.id, session.user.role);
  if (!access) return null;

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: {
      lead: { select: { id: true, full_name: true, username: true, role: true } },
      members: {
        include: { user: { select: { id: true, full_name: true, username: true, role: true } } },
        orderBy: { created_at: "asc" },
      },
      invites: {
        where: { status: "PENDING" },
        include: { user: { select: { id: true, full_name: true, username: true, role: true } } },
        orderBy: { created_at: "desc" },
      },
      tasks: {
        where: { is_archived: false },
        include: { assigned_to: { select: { id: true, full_name: true, username: true } } },
        orderBy: [{ order_index: "desc" }, { created_at: "desc" }],
      },
      resources: {
        include: { created_by: { select: { id: true, full_name: true } } },
        orderBy: [{ environment: "asc" }, { created_at: "desc" }],
      },
    },
  });
  if (!project) return null;

  return {
    ...project,
    current_user_id: session.user.id,
    current_user_role: session.user.role,
    canManageTeam: session.user.role === "MANAGER" || session.user.role === "SCRUM_MASTER",
    canInviteMembers: session.user.role === "MANAGER" || session.user.role === "SCRUM_MASTER" || project.lead_id === session.user.id,
    canManageMainResources: access.isPrivileged,
    resources: project.resources.map((resource) => {
      const safeResource = { ...resource };
      delete safeResource.credentials_ciphertext;
      delete safeResource.file_key;
      return {
        ...safeResource,
        file_size: resource.file_size === null ? null : Number(resource.file_size),
        hasCredentials: Boolean(resource.credentials_ciphertext),
        canViewCredentials: Boolean(resource.credentials_ciphertext) &&
          (access.isPrivileged || (access.isMember && resource.credentials_visible_to_members)),
        canManage: canManageResource(
          resource.environment,
          resource.created_by_id,
          session.user.id,
          session.user.role,
          access.isPrivileged
        ),
      };
    }),
  };
}

export async function createProjectUrlAction(input: {
  projectId: string;
  environment: "MAIN" | "TEST";
  title: string;
  description?: string;
  url: string;
  username?: string;
  password?: string;
  credentialsVisibleToMembers?: boolean;
}) {
  const session = await getSessionFromCookies();
  if (!session) return { success: false, error: "Not authenticated" };

  const parsed = projectResourceUrlSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid resource data" };

  const access = await getProjectResourceAccess(parsed.data.projectId, session.user.id, session.user.role);
  if (!access) return { success: false, error: "Project not found" };
  if (parsed.data.environment === "MAIN" && !access.isPrivileged) {
    return { success: false, error: "Only the project lead, Scrum Masters, and Managers can manage Main resources" };
  }

  let credentialsCiphertext: string | null = null;
  if (parsed.data.username || parsed.data.password) {
    try {
      credentialsCiphertext = encryptProjectCredentials({
        username: parsed.data.username,
        password: parsed.data.password,
      });
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : "Credential encryption is not configured" };
    }
  }

  const resource = await prisma.projectResource.create({
    data: {
      project_id: parsed.data.projectId,
      resource_type: "URL",
      environment: parsed.data.environment,
      title: parsed.data.title,
      description: parsed.data.description || null,
      url: parsed.data.url,
      credentials_ciphertext: credentialsCiphertext,
      credentials_visible_to_members: credentialsCiphertext ? parsed.data.credentialsVisibleToMembers : false,
      created_by_id: session.user.id,
    },
  });
  await logActivity(prisma, {
    userId: session.user.id,
    activityType: "PROJECT_RESOURCE_CREATED",
    projectId: parsed.data.projectId,
    projectResourceId: resource.id,
    description: `Added ${parsed.data.environment.toLowerCase()} URL "${resource.title}" to project ${access.project.code}`,
  });
  revalidatePath(`/projects/${parsed.data.projectId}`);
  revalidatePath("/activity-logs");
  return { success: true };
}

export async function updateProjectUrlAction(input: {
  resourceId: string;
  title: string;
  description?: string;
  url: string;
  username?: string;
  password?: string;
  credentialsVisibleToMembers?: boolean;
  clearCredentials?: boolean;
}) {
  const session = await getSessionFromCookies();
  if (!session) return { success: false, error: "Not authenticated" };
  const resource = await prisma.projectResource.findUnique({ where: { id: input.resourceId } });
  if (!resource || resource.resource_type !== "URL") return { success: false, error: "URL resource not found" };
  const access = await getProjectResourceAccess(resource.project_id, session.user.id, session.user.role);
  if (!access || !canManageResource(resource.environment, resource.created_by_id, session.user.id, session.user.role, access.isPrivileged)) {
    return { success: false, error: "You cannot edit this project resource" };
  }

  const parsed = projectResourceUrlSchema.safeParse({
    ...input,
    projectId: resource.project_id,
    environment: resource.environment,
  });
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid resource data" };

  let credentialsCiphertext = resource.credentials_ciphertext;
  if (input.clearCredentials) {
    credentialsCiphertext = null;
  } else if (parsed.data.username || parsed.data.password) {
    try {
      credentialsCiphertext = encryptProjectCredentials({ username: parsed.data.username, password: parsed.data.password });
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : "Credential encryption is not configured" };
    }
  }

  await prisma.projectResource.update({
    where: { id: resource.id },
    data: {
      title: parsed.data.title,
      description: parsed.data.description || null,
      url: parsed.data.url,
      credentials_ciphertext: credentialsCiphertext,
      credentials_visible_to_members: credentialsCiphertext ? parsed.data.credentialsVisibleToMembers : false,
    },
  });
  await logActivity(prisma, {
    userId: session.user.id,
    activityType: "PROJECT_RESOURCE_UPDATED",
    projectId: resource.project_id,
    projectResourceId: resource.id,
    description: `Updated ${resource.environment.toLowerCase()} URL "${parsed.data.title}" in project ${access.project.code}`,
  });
  revalidatePath(`/projects/${resource.project_id}`);
  revalidatePath("/activity-logs");
  return { success: true };
}

export async function getProjectResourceCredentialsAction(resourceId: string) {
  const session = await getSessionFromCookies();
  if (!session) return { success: false, error: "Not authenticated" };
  const resource = await prisma.projectResource.findUnique({ where: { id: resourceId } });
  if (!resource || resource.resource_type !== "URL" || !resource.credentials_ciphertext) {
    return { success: false, error: "Credentials not found" };
  }
  const access = await getProjectResourceAccess(resource.project_id, session.user.id, session.user.role);
  if (!access || !(access.isPrivileged || (access.isMember && resource.credentials_visible_to_members))) {
    return { success: false, error: "You cannot view these credentials" };
  }
  try {
    return { success: true, credentials: decryptProjectCredentials(resource.credentials_ciphertext) };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : "Unable to decrypt credentials" };
  }
}

export async function updateProjectApkMetadataAction(input: {
  resourceId: string;
  title: string;
  description?: string;
}) {
  const session = await getSessionFromCookies();
  if (!session) return { success: false, error: "Not authenticated" };
  const title = input.title.trim();
  const description = input.description?.trim() ?? "";
  if (!title || title.length > 160 || description.length > 2000) {
    return { success: false, error: "Enter a title and a description under 2000 characters" };
  }

  const resource = await prisma.projectResource.findUnique({ where: { id: input.resourceId } });
  if (!resource || resource.resource_type !== "APK") return { success: false, error: "APK resource not found" };
  const access = await getProjectResourceAccess(resource.project_id, session.user.id, session.user.role);
  if (!access || !canManageResource(resource.environment, resource.created_by_id, session.user.id, session.user.role, access.isPrivileged)) {
    return { success: false, error: "You cannot edit this project resource" };
  }

  await prisma.projectResource.update({
    where: { id: resource.id },
    data: { title, description: description || null },
  });
  await logActivity(prisma, {
    userId: session.user.id,
    activityType: "PROJECT_RESOURCE_UPDATED",
    projectId: resource.project_id,
    projectResourceId: resource.id,
    description: `Updated ${resource.environment.toLowerCase()} APK "${title}" in project ${access.project.code}`,
  });
  revalidatePath(`/projects/${resource.project_id}`);
  revalidatePath("/activity-logs");
  return { success: true };
}

export async function deleteProjectResourceAction(resourceId: string, reason: string) {
  const session = await getSessionFromCookies();
  if (!session) return { success: false, error: "Not authenticated" };
  const parsed = deleteProjectResourceSchema.safeParse({ resourceId, reason });
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid deletion request" };

  const resource = await prisma.projectResource.findUnique({ where: { id: resourceId } });
  if (!resource) return { success: false, error: "Project resource not found" };
  const access = await getProjectResourceAccess(resource.project_id, session.user.id, session.user.role);
  if (!access || !canManageResource(resource.environment, resource.created_by_id, session.user.id, session.user.role, access.isPrivileged)) {
    return { success: false, error: "You cannot delete this project resource" };
  }

  await prisma.$transaction(async (tx) => {
    await logActivity(tx, {
      userId: session.user.id,
      activityType: "PROJECT_RESOURCE_DELETED",
      projectId: resource.project_id,
      projectResourceId: resource.id,
      description: `Deleted ${resource.environment.toLowerCase()} ${resource.resource_type.toLowerCase()} "${resource.title}" from project ${access.project.code}`,
      reason: parsed.data.reason,
    });
    await tx.projectResource.delete({ where: { id: resource.id } });
  });

  if (resource.file_key) {
    await r2.send(new DeleteObjectCommand({ Bucket: R2_BUCKET_NAME, Key: resource.file_key })).catch((error) => {
      console.error("Failed to remove project APK from R2:", error);
    });
  }
  revalidatePath(`/projects/${resource.project_id}`);
  revalidatePath("/activity-logs");
  return { success: true };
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
  revalidatePath(`/projects/${input.projectId}`);
  revalidatePath("/tasks");

  return { success: true };
}
