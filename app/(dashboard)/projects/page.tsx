import { Suspense } from "react";
import { getProjectsAction } from "@/services/project.service";
import { getUsersAction } from "@/services/user.service";
import { getWorkspaceMembersForInviteAction } from "@/services/invite.service";
import { getSessionFromCookies } from "@/lib/auth/session";
import { CreateProjectModal } from "@/components/projects/CreateProjectModal";
import { ProjectCard } from "@/components/projects/ProjectCard";
import { FolderKanban } from "lucide-react";

async function ProjectsContent() {
  const [projects, users, inviteableMembers, session] = await Promise.all([
    getProjectsAction().catch(() => []),
    getUsersAction().catch(() => []),
    getWorkspaceMembersForInviteAction().catch(() => []),
    getSessionFromCookies(),
  ]);

  const activeUsers = inviteableMembers.length > 0
    ? inviteableMembers
    : users.filter((u) => u.is_active);
  const projectLeads = activeUsers.filter(
    (u) => u.role === "DEVELOPER" || u.role === "SCRUM_MASTER"
  );
  const canManage =
    session?.user.role === "MANAGER" || session?.user.role === "SCRUM_MASTER";
  const usedColors = projects.map((p) => p.color);

  return (
    <div className="space-y-6 w-full max-w-7xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 rounded-tags mb-1.5 font-medium">
            <FolderKanban className="w-3.5 h-3.5" />
            Project Workspaces
          </div>
          <h1 className="text-2xl font-medium tracking-tight text-charcoal">Projects</h1>
          <p className="text-sm text-steel mt-0.5">
            {canManage
              ? "Create projects, assign team leads & multi-project members, and monitor project-wise workload."
              : "Projects you lead or participate in across the workspace."}
          </p>
        </div>

        {canManage && (
          <CreateProjectModal
            usedColors={usedColors}
            projectLeads={projectLeads}
            allUsers={activeUsers}
          />
        )}
      </div>

      {projects.length === 0 ? (
        <div className="py-16 text-center rounded-cards border border-dashed border-ash bg-paper-mist/30 text-sm text-fog">
          No projects created yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {projects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              projectLeads={projectLeads}
              allUsers={activeUsers}
              canManage={canManage}
              currentUserId={session?.user.id}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function ProjectsPage() {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse bg-paper-mist rounded-cards" />}>
      <ProjectsContent />
    </Suspense>
  );
}
