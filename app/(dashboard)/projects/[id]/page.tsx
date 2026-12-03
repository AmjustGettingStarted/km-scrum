import { notFound } from "next/navigation";
import { ProjectDetailsView } from "@/components/projects/ProjectDetailsView";
import { getProjectDetailsAction } from "@/services/project.service";
import { getWorkspaceMembersForInviteAction } from "@/services/invite.service";

export default async function ProjectDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const project = await getProjectDetailsAction(id).catch(() => null);
  if (!project) notFound();
  const allUsers = project.canInviteMembers
    ? await getWorkspaceMembersForInviteAction()
    : [];
  const projectLeads = allUsers.filter(
    (user) => user.role === "DEVELOPER" || user.role === "SCRUM_MASTER"
  );
  return <ProjectDetailsView project={project} allUsers={allUsers} projectLeads={projectLeads} />;
}
