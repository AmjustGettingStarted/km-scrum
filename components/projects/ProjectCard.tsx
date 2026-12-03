"use client";

import Link from "next/link";
import { ArrowRight, Crown, Users } from "lucide-react";
import type { TaskStatus } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { TASK_STATUS_META } from "@/lib/task-status-meta";

interface ProjectMemberUser {
  id: string;
  full_name: string;
  username: string;
  role: string;
}

interface ProjectTaskItem {
  id: string;
  task_code: string;
  title: string;
  status: TaskStatus;
  scheduled_date: Date | string;
  assigned_to: {
    id: string;
    full_name: string;
    username: string;
  } | null;
}

interface ProjectCardProps {
  project: {
    id: string;
    code: string;
    name: string;
    description: string | null;
    color: string;
    lead: { id: string; full_name: string; username: string } | null;
    members: { user: ProjectMemberUser }[];
    invites?: { id: string; user: ProjectMemberUser }[];
    tasks: ProjectTaskItem[];
  };
}

export function ProjectCard({ project }: ProjectCardProps) {
  const pendingInvites = project.invites ?? [];
  const todayTasks = project.tasks;

  const tasksByDev = new Map<string, { name: string; tasks: ProjectTaskItem[] }>();
  for (const { user } of project.members) {
    tasksByDev.set(user.id, { name: user.full_name, tasks: [] });
  }
  for (const task of todayTasks) {
    const id = task.assigned_to?.id ?? "UNASSIGNED";
    const name = task.assigned_to?.full_name ?? "Unassigned";
    if (!tasksByDev.has(id)) tasksByDev.set(id, { name, tasks: [] });
    tasksByDev.get(id)!.tasks.push(task);
  }

  return (
    <Card className="flex flex-col overflow-hidden p-0">
      <div className="h-2 w-full" style={{ backgroundColor: project.color }} />
      <div className="flex flex-1 flex-col space-y-4 p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="mb-1 flex items-center gap-2">
              <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: project.color }} />
              <span className="font-mono text-xs font-semibold text-steel">{project.code}</span>
            </div>
            <h3 className="text-base font-semibold leading-snug text-charcoal">{project.name}</h3>
            {project.description && <p className="mt-1 line-clamp-2 text-xs text-steel">{project.description}</p>}
          </div>
          <Badge variant="outline" className="shrink-0 text-[10px]">{todayTasks.length} task{todayTasks.length === 1 ? "" : "s"} today</Badge>
        </div>

        <div className="space-y-3 rounded-cards border border-ash/70 bg-paper-mist/50 p-2.5 text-xs">
          <div>
            <div className="mb-1 flex items-center gap-1.5 font-medium text-charcoal">
              <Crown className="h-3.5 w-3.5 text-amber-600" /> Team Lead
            </div>
            <span className="text-steel">{project.lead?.full_name ?? "No Lead Assigned"}</span>
          </div>
          <div>
            <div className="mb-1 flex items-center gap-1.5 font-medium text-steel">
              <Users className="h-3.5 w-3.5" /> Members ({project.members.length})
            </div>
            <div className="flex flex-wrap gap-1.5">
              {project.members.length === 0 && pendingInvites.length === 0 ? (
                <span className="text-[11px] italic text-fog">No members assigned yet</span>
              ) : (
                <>
                  {project.members.map(({ user }) => (
                    <span key={user.id} className="rounded-tags border border-ash bg-canvas-white px-2 py-0.5 text-[11px] text-charcoal">
                      {user.full_name}
                    </span>
                  ))}
                  {pendingInvites.map((invite) => (
                    <span key={invite.id} className="rounded-tags border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] text-amber-800">
                      {invite.user.full_name} (Pending)
                    </span>
                  ))}
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex-1 space-y-2 border-t border-ash/60 pt-3">
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-steel">Today&apos;s Developer Work</span>
          {todayTasks.length === 0 ? (
            <p className="text-xs italic text-fog">No tasks scheduled for today.</p>
          ) : (
            <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
              {Array.from(tasksByDev.entries()).map(([developerId, group]) => group.tasks.length === 0 ? null : (
                <div key={developerId} className="space-y-1 rounded-inputs border border-ash/50 bg-paper-mist/40 p-2">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-charcoal">
                    <span>{group.name}</span>
                    <span className="font-normal text-fog">{group.tasks.length} task{group.tasks.length === 1 ? "" : "s"}</span>
                  </div>
                  {group.tasks.map((task) => (
                    <div key={task.id} className="flex items-center justify-between gap-2 text-[11px]">
                      <Link href={`/tasks/${task.id}`} className="truncate text-steel hover:text-electric-blue hover:underline">
                        <span className="mr-1 font-mono font-semibold text-charcoal">{task.task_code}</span>{task.title}
                      </Link>
                      <Badge variant="outline" className="inline-flex shrink-0 items-center gap-1 px-1.5 py-0 text-[9px]">
                        <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${TASK_STATUS_META[task.status].accentColor}`} />
                        {TASK_STATUS_META[task.status].label}
                      </Badge>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-ash/60 pt-2">
          <Link href={`/tasks?project=${project.id}`} className="inline-flex items-center gap-1 text-xs font-medium text-electric-blue hover:underline">
            View Project Tasks <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link href={`/projects/${project.id}`} className="inline-flex items-center gap-1 text-xs font-medium text-electric-blue hover:underline">
            Open Project <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </Card>
  );
}
