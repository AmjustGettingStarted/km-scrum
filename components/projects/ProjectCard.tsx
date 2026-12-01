"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { updateProjectTeamAction } from "@/services/project.service";
import { Crown, Users, ArrowRight, UserPlus } from "lucide-react";
import type { TaskStatus } from "@prisma/client";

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
    tasks: ProjectTaskItem[];
  };
  developers: ProjectMemberUser[];
  allUsers: ProjectMemberUser[];
  canManage: boolean;
}

export function ProjectCard({
  project,
  developers,
  allUsers,
  canManage,
}: ProjectCardProps) {
  const router = useRouter();
  const [isMembersOpen, setIsMembersOpen] = useState(false);
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>(() =>
    project.members.map((m) => m.user.id)
  );
  const [leadId, setLeadId] = useState(project.lead?.id ?? "");
  const [isSaving, setIsSaving] = useState(false);

  const handleLeadChange = async (nextLeadId: string) => {
    setLeadId(nextLeadId);
    setIsSaving(true);
    try {
      await updateProjectTeamAction({
        projectId: project.id,
        leadId: nextLeadId || null,
        memberIds: project.members.map((m) => m.user.id),
      });
      router.refresh();
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveMembers = async () => {
    setIsSaving(true);
    try {
      await updateProjectTeamAction({
        projectId: project.id,
        leadId: leadId || null,
        memberIds: selectedMemberIds,
      });
      setIsMembersOpen(false);
      router.refresh();
    } finally {
      setIsSaving(false);
    }
  };

  const toggleMember = (userId: string) => {
    setSelectedMemberIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const completedCount = project.tasks.filter(
    (t) => t.status === "COMPLETED" || t.status === "RELEASED"
  ).length;
  const openCount = project.tasks.length - completedCount;

  // Group project tasks by developer so managers can see what each developer is doing in this project
  const tasksByDev = new Map<string, { name: string; tasks: ProjectTaskItem[] }>();
  for (const m of project.members) {
    tasksByDev.set(m.user.id, { name: m.user.full_name, tasks: [] });
  }
  for (const t of project.tasks) {
    const key = t.assigned_to?.id ?? "UNASSIGNED";
    const name = t.assigned_to?.full_name ?? "Unassigned";
    if (!tasksByDev.has(key)) {
      tasksByDev.set(key, { name, tasks: [] });
    }
    tasksByDev.get(key)!.tasks.push(t);
  }

  return (
    <>
      <Card className="p-0 overflow-hidden flex flex-col">
        {/* Unique Colored Header Strip */}
        <div className="h-2 w-full" style={{ backgroundColor: project.color }} />

        <div className="p-4 space-y-4 flex-1 flex flex-col">
          {/* Header */}
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span
                  className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: project.color }}
                />
                <span className="font-mono text-xs font-semibold text-steel">
                  {project.code}
                </span>
              </div>
              <h3 className="text-base font-semibold text-charcoal leading-snug">
                {project.name}
              </h3>
              {project.description && (
                <p className="text-xs text-steel mt-1 line-clamp-2">
                  {project.description}
                </p>
              )}
            </div>

            <div className="text-right shrink-0 text-[11px]">
              <Badge variant="outline" className="text-[10px]">
                {openCount} open &bull; {completedCount} done
              </Badge>
            </div>
          </div>

          {/* Team Lead Selector inside Card */}
          <div className="p-2.5 rounded-cards bg-paper-mist/50 border border-ash/70 space-y-1.5 text-xs">
            <div className="flex items-center gap-1.5 font-medium text-charcoal">
              <Crown className="w-3.5 h-3.5 text-amber-600" />
              <span>Team Lead / Project Lead</span>
            </div>
            {canManage ? (
              <select
                value={leadId}
                disabled={isSaving}
                onChange={(e) => handleLeadChange(e.target.value)}
                aria-label="Project team lead"
                className="w-full h-8 px-2 text-xs rounded-inputs border border-ash bg-canvas-white text-charcoal focus:outline-none focus:border-electric-blue cursor-pointer"
              >
                <option value="">No Lead Assigned</option>
                {developers.map((dev) => (
                  <option key={dev.id} value={dev.id}>
                    {dev.full_name} (@{dev.username})
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-steel block">
                {project.lead ? project.lead.full_name : "No Lead Assigned"}
              </span>
            )}
          </div>

          {/* Members */}
          <div className="space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-medium text-steel">
                <Users className="w-3.5 h-3.5" />
                Members ({project.members.length})
              </span>
              {canManage && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedMemberIds(project.members.map((m) => m.user.id));
                    setIsMembersOpen(true);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-electric-blue hover:underline cursor-pointer"
                >
                  <UserPlus className="w-3 h-3" />
                  Manage
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {project.members.length === 0 ? (
                <span className="text-[11px] text-fog italic">No members assigned yet</span>
              ) : (
                project.members.map(({ user }) => (
                  <span
                    key={user.id}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-tags bg-paper-mist border border-ash text-[11px] text-charcoal"
                  >
                    {project.lead?.id === user.id && (
                      <Crown className="w-2.5 h-2.5 text-amber-600" />
                    )}
                    {user.full_name}
                  </span>
                ))
              )}
            </div>
          </div>

          {/* Project-wise Developer Work Breakdown */}
          <div className="border-t border-ash/60 pt-3 space-y-2 flex-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-steel block">
              Developer Work in Project
            </span>
            {project.tasks.length === 0 ? (
              <p className="text-xs text-fog italic">No tasks created in this project yet.</p>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {Array.from(tasksByDev.entries()).map(([devId, group]) =>
                  group.tasks.length === 0 ? null : (
                    <div
                      key={devId}
                      className="p-2 rounded-inputs bg-paper-mist/40 border border-ash/50 space-y-1"
                    >
                      <div className="text-[11px] font-semibold text-charcoal flex items-center justify-between">
                        <span>{group.name}</span>
                        <span className="text-fog font-normal">
                          {group.tasks.length} task{group.tasks.length === 1 ? "" : "s"}
                        </span>
                      </div>
                      {group.tasks.slice(0, 4).map((t) => (
                        <div
                          key={t.id}
                          className="flex items-center justify-between gap-2 text-[11px]"
                        >
                          <Link
                            href={`/tasks/${t.id}`}
                            className="truncate text-steel hover:text-electric-blue hover:underline"
                          >
                            <span className="font-mono font-semibold text-charcoal mr-1">
                              {t.task_code}
                            </span>
                            {t.title}
                          </Link>
                          <Badge variant="outline" className="text-[9px] px-1.5 py-0 shrink-0">
                            {t.status.replace("_", " ")}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  )
                )}
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-ash/60 flex justify-end">
            <Link
              href={`/tasks?project=${project.id}`}
              className="inline-flex items-center gap-1 text-xs font-medium text-electric-blue hover:underline"
            >
              View Project Tasks
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </Card>

      {/* Manage Members Modal */}
      <Dialog open={isMembersOpen} onOpenChange={setIsMembersOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">
              Manage Members — {project.name}
            </DialogTitle>
          </DialogHeader>
          <div className="max-h-64 overflow-y-auto border border-ash rounded-cards p-2 space-y-1 text-xs bg-paper-mist/30">
            {allUsers.map((u) => {
              const checked = selectedMemberIds.includes(u.id) || leadId === u.id;
              return (
                <label
                  key={u.id}
                  className="flex items-center justify-between px-2 py-1.5 rounded hover:bg-canvas-white cursor-pointer select-none"
                >
                  <span className="flex items-center gap-2 text-charcoal">
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={leadId === u.id}
                      onChange={() => toggleMember(u.id)}
                      className="rounded border-ash"
                    />
                    <span>{u.full_name}</span>
                  </span>
                  <span className="text-[10px] text-fog uppercase">
                    {u.role.replace("_", " ")}
                  </span>
                </label>
              );
            })}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsMembersOpen(false)}
              disabled={isSaving}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={handleSaveMembers}
              disabled={isSaving}
            >
              {isSaving ? "Saving..." : "Save Members"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
