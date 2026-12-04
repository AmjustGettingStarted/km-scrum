import { NextResponse } from "next/server";
import { DeleteObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { getSessionFromCookies } from "@/lib/auth/session";
import { logActivity } from "@/services/activity.service";
import { r2, R2_BUCKET_NAME } from "@/lib/r2";

const MAX_APK_SIZE = 150 * 1024 * 1024;

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  let uploadedKey: string | null = null;
  try {
    const session = await getSessionFromCookies();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { id: projectId } = await params;
    const formData = await request.formData();
    const title = String(formData.get("title") ?? "").trim();
    const description = String(formData.get("description") ?? "").trim();
    const environment = String(formData.get("environment") ?? "");
    const resourceId = String(formData.get("resourceId") ?? "") || null;
    const file = formData.get("file");

    if (!title || title.length > 160) {
      return NextResponse.json({ error: "Enter a title (maximum 160 characters)" }, { status: 400 });
    }
    if (description.length > 2000) {
      return NextResponse.json({ error: "Description must be 2000 characters or fewer" }, { status: 400 });
    }
    if (environment !== "MAIN" && environment !== "TEST") {
      return NextResponse.json({ error: "Invalid project resource environment" }, { status: 400 });
    }
    if (!(file instanceof File) || !file.size || !file.name.toLowerCase().endsWith(".apk")) {
      return NextResponse.json({ error: "Select a valid APK file" }, { status: 400 });
    }
    if (file.size > MAX_APK_SIZE) {
      return NextResponse.json({ error: "APK exceeds the 150 MB limit" }, { status: 400 });
    }

    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: {
        id: true,
        code: true,
        is_active: true,
        lead_id: true,
        members: { select: { user_id: true } },
      },
    });
    const isMember = Boolean(project?.members.some((member) => member.user_id === session.user.id));
    const isLead = project?.lead_id === session.user.id;
    const isPrivileged = session.user.role === "MANAGER" || session.user.role === "SCRUM_MASTER" || isLead;
    if (!project || !project.is_active || (session.user.role === "DEVELOPER" && !isMember && !isLead)) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }
    if (environment === "MAIN" && !isPrivileged) {
      return NextResponse.json({ error: "Only project leads, Scrum Masters, and Managers can upload Main APKs" }, { status: 403 });
    }

    let existing = null;
    if (resourceId) {
      existing = await prisma.projectResource.findFirst({
        where: { id: resourceId, project_id: projectId, resource_type: "APK" },
      });
      if (!existing || existing.environment !== environment) {
        return NextResponse.json({ error: "Project APK not found" }, { status: 404 });
      }
      if (!isPrivileged && (session.user.role !== "DEVELOPER" || existing.created_by_id !== session.user.id || environment !== "TEST")) {
        return NextResponse.json({ error: "You can only update your own Test APKs" }, { status: 403 });
      }
    }

    const safeFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    uploadedKey = `projects/${projectId}/${environment.toLowerCase()}/${randomUUID()}-${safeFileName}`;
    const mimeType = "application/vnd.android.package-archive";
    await r2.send(new PutObjectCommand({
      Bucket: R2_BUCKET_NAME,
      Key: uploadedKey,
      Body: Buffer.from(await file.arrayBuffer()),
      ContentType: mimeType,
    }));

    const saved = existing
      ? await prisma.projectResource.update({
          where: { id: existing.id },
          data: {
            title,
            description: description || null,
            file_key: uploadedKey,
            file_name: file.name,
            file_size: BigInt(file.size),
            mime_type: mimeType,
          },
        })
      : await prisma.projectResource.create({
          data: {
            project_id: projectId,
            resource_type: "APK",
            environment,
            title,
            description: description || null,
            file_key: uploadedKey,
            file_name: file.name,
            file_size: BigInt(file.size),
            mime_type: mimeType,
            created_by_id: session.user.id,
          },
        });

    await logActivity(prisma, {
      userId: session.user.id,
      activityType: existing ? "PROJECT_RESOURCE_UPDATED" : "PROJECT_RESOURCE_CREATED",
      projectId,
      projectResourceId: saved.id,
      description: `${existing ? "Updated" : "Uploaded"} ${environment.toLowerCase()} APK "${title}" in project ${project.code}`,
    });
    if (existing?.file_key && existing.file_key !== uploadedKey) {
      await r2.send(new DeleteObjectCommand({ Bucket: R2_BUCKET_NAME, Key: existing.file_key })).catch((error) => {
        console.error("Failed to remove replaced project APK from R2:", error);
      });
    }

    return NextResponse.json({ success: true, resourceId: saved.id });
  } catch (error) {
    if (uploadedKey) {
      await r2.send(new DeleteObjectCommand({ Bucket: R2_BUCKET_NAME, Key: uploadedKey })).catch(() => {});
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "APK upload failed" },
      { status: 500 }
    );
  }
}
