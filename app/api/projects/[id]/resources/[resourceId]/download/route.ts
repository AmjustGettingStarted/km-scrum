import { NextResponse } from "next/server";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { prisma } from "@/lib/prisma";
import { getSessionFromCookies } from "@/lib/auth/session";
import { r2, R2_BUCKET_NAME } from "@/lib/r2";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; resourceId: string }> }
) {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id: projectId, resourceId } = await params;
  const resource = await prisma.projectResource.findFirst({
    where: { id: resourceId, project_id: projectId, resource_type: "APK" },
    select: {
      file_key: true,
      file_name: true,
      project: {
        select: {
          is_active: true,
          lead_id: true,
          members: { where: { user_id: session.user.id }, select: { id: true } },
        },
      },
    },
  });
  if (!resource || !resource.project.is_active || !resource.file_key) {
    return NextResponse.json({ error: "Project APK not found" }, { status: 404 });
  }
  const isMember = resource.project.members.length > 0 || resource.project.lead_id === session.user.id;
  if (session.user.role === "DEVELOPER" && !isMember) {
    return NextResponse.json({ error: "Project APK not found" }, { status: 404 });
  }

  const safeName = (resource.file_name ?? "project.apk").replace(/[\r\n"\\]/g, "_");
  const url = await getSignedUrl(
    r2,
    new GetObjectCommand({
      Bucket: R2_BUCKET_NAME,
      Key: resource.file_key,
      ResponseContentDisposition: `attachment; filename="${safeName}"`,
    }),
    { expiresIn: 300 }
  );
  return NextResponse.redirect(url);
}
