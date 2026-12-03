"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownSelect } from "@/components/ui/dropdown-select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { updateProjectTeamAction } from "@/services/project.service";
import {
  inviteProjectMemberAction,
  revokeProjectInviteAction,
} from "@/services/invite.service";
import { Crown, Users, ArrowRight, UserPlus, Clock, X, AlertCircle } from "lucide-react";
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
    invites?: { id: string; user: ProjectMemberUser }[];
    tasks: ProjectTaskItem[];
  };
  projectLeads: ProjectMemberUser[];
  allUsers: ProjectMemberUser[];
  canManage: boolean;
  currentUserId?: string;
}

export function ProjectCard({
  project,
  projectLeads,
  allUsers,
  canManage,
  currentUserId,
}: ProjectCardProps) {
  const router = useRouter();
  const [isMembersOpen, setIsMembersOpen] = useState(false);
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [inviteUserIds, setInviteUserIds] = useState<string[]>([]);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>(() =>
    project.members.map((m) => m.user.id)
  );
  const [leadId, setLeadId] = useState(project.lead?.id ?? "");
  const [pendingLeadId, setPendingLeadId] = useState<string | null>(null);
  const [isLeadConfirmOpen, setIsLeadConfirmOpen] = useState(false);
  const [leadChangeError, setLeadChangeError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const canInviteMembers = canManage || project.lead?.id === currentUserId;
  const pendingInvites = project.invites ?? [];
  const memberAndPendingIds = new Set([
    ...project.members.map((m) => m.user.id),
    ...pendingInvites.map((i) => i.user.id),
  ]);
  const invitableUsers = allUsers.filter((u) => !memberAndPendingIds.has(u.id));

  const toggleInviteUser = (uid: string) => {
    setInviteUserIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleSendProjectInvite = async () => {
    if (inviteUserIds.length === 0) return;
    setIsSaving(true);
    setInviteError(null);
    try {
      for (const uid of inviteUserIds) {
        const res = await inviteProjectMemberAction(project.id, uid);
        if (!res.success) {
          setInviteError(res.error ?? "Failed to send invite");
          return;
        }
      }
      setInviteUserIds([]);
      setIsInviteOpen(false);
      router.refresh();
    } finally {
      setIsSaving(false);
    }
  };

  const handleRevokeInvite = async (inviteId: string) => {
    setIsSaving(true);
    try {
      await revokeProjectInviteAction(inviteId);
      router.refresh();
    } finally {
      setIsSaving(false);
    }
  };

  const requestLeadChange = (nextLeadId: string) => {
    if (nextLeadId === leadId) return;
    setPendingLeadId(nextLeadId);
    setLeadChangeError(null);
    setIsLeadConfirmOpen(true);
  };

  const handleLeadChange = async () => {
    if (pendingLeadId === null) return;
    setIsSaving(true);
    setLeadChangeError(null);
    try {
      const result = await updateProjectTeamAction({
        projectId: project.id,
        leadId: pendingLeadId || null,
        memberIds: project.members.map((m) => m.user.id),
      });
      if (!result.success) {
        setLeadChangeError(result.error ?? "Failed to change project lead");
        return;
      }
      setLeadId(pendingLeadId);
      setIsLeadConfirmOpen(false);
      setPendingLeadId(null);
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
              <DropdownSelect
                value={leadId}
                disabled={isSaving}
                onChange={(e) => requestLeadChange(e.target.value)}
                aria-label="Project team lead"
                className="w-full h-8 px-2 text-xs rounded-inputs border border-ash bg-canvas-white text-charcoal focus:outline-none focus:border-electric-blue cursor-pointer"
              >
                <option value="">No Lead Assigned</option>
                {projectLeads.map((lead) => (
                  <option key={lead.id} value={lead.id}>
                    {lead.full_name} (@{lead.username}) —{" "}
                    {lead.role === "SCRUM_MASTER" ? "Scrum Master" : "Developer"}
                  </option>
                ))}
              </DropdownSelect>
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
              <div className="flex items-center gap-2.5">
                {canInviteMembers && (
                  <button
                    type="button"
                    onClick={() => {
                      setInviteError(null);
                      setInviteUserIds([]);
                      setIsInviteOpen(true);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-electric-blue hover:underline cursor-pointer"
                  >
                    <UserPlus className="w-3 h-3" />
                    Invite
                  </button>
                )}
                {canManage && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedMemberIds(project.members.map((m) => m.user.id));
                      setIsMembersOpen(true);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-steel hover:text-charcoal hover:underline cursor-pointer"
                  >
                    Manage
                  </button>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {project.members.length === 0 && pendingInvites.length === 0 ? (
                <span className="text-[11px] text-fog italic">No members assigned yet</span>
              ) : (
                <>
                  {project.members.map(({ user }) => (
                    <span
                      key={user.id}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-tags bg-paper-mist border border-ash text-[11px] text-charcoal"
                    >
                      {project.lead?.id === user.id && (
                        <Crown className="w-2.5 h-2.5 text-amber-600" />
                      )}
                      {user.full_name}
                    </span>
                  ))}
                  {pendingInvites.map((inv) => (
                    <span
                      key={inv.id}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-tags bg-amber-50 border border-amber-200 text-[11px] text-amber-800"
                    >
                      <Clock className="w-2.5 h-2.5 text-amber-600" />
                      {inv.user.full_name} (Pending)
                      {canInviteMembers && (
                        <button
                          type="button"
                          onClick={() => handleRevokeInvite(inv.id)}
                          title="Revoke invite"
                          className="ml-0.5 hover:text-red-600 cursor-pointer"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      )}
                    </span>
                  ))}
                </>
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

      {/* Invite Member Modal */}
      <Dialog open={isInviteOpen} onOpenChange={setIsInviteOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">
              Invite Member to {project.name}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            {inviteError && (
              <div className="p-2.5 rounded-inputs bg-red-50 border border-red-200 text-red-800 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                <span>{inviteError}</span>
              </div>
            )}
            <p className="text-steel">
              Send project invites ({inviteUserIds.length} selected). They can accept or decline from their notification bell.
            </p>
            <div className="max-h-56 overflow-y-auto border border-ash rounded-cards p-2 space-y-1 bg-paper-mist/30">
              {invitableUsers.length === 0 ? (
                <p className="text-[11px] text-fog italic py-2 text-center">
                  All workspace members are already in or invited to this project.
                </p>
              ) : (
                invitableUsers.map((u) => (
                  <label
                    key={u.id}
                    className="flex items-center justify-between px-2 py-1.5 rounded hover:bg-canvas-white cursor-pointer select-none"
                  >
                    <span className="flex items-center gap-2 text-charcoal">
                      <input
                        type="checkbox"
                        checked={inviteUserIds.includes(u.id)}
                        onChange={() => toggleInviteUser(u.id)}
                        className="rounded border-ash"
                      />
                      <span>{u.full_name}</span>
                      <span className="text-[10px] text-fog">(@{u.username})</span>
                    </span>
                    <span className="text-[10px] text-fog uppercase">
                      {u.role.replace("_", " ")}
                    </span>
                  </label>
                ))
              )}
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsInviteOpen(false)}
              disabled={isSaving}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={handleSendProjectInvite}
              disabled={isSaving || inviteUserIds.length === 0}
            >
              {isSaving
                ? "Sending..."
                : `Send Invite${inviteUserIds.length > 1 ? `s (${inviteUserIds.length})` : ""}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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

      <Dialog
        open={isLeadConfirmOpen}
        onOpenChange={(open) => {
          if (!isSaving) {
            setIsLeadConfirmOpen(open);
            if (!open) setPendingLeadId(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">
              Confirm project lead change
            </DialogTitle>
            <DialogDescription>
              Change the lead for {project.name} to{" "}
              {pendingLeadId
                ? projectLeads.find((lead) => lead.id === pendingLeadId)?.full_name ?? "the selected user"
                : "No Lead Assigned"}
              ?
            </DialogDescription>
          </DialogHeader>
          {leadChangeError && (
            <p className="text-xs text-red-700" role="alert">
              {leadChangeError}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSaving}
              onClick={() => {
                setIsLeadConfirmOpen(false);
                setPendingLeadId(null);
                setLeadChangeError(null);
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={isSaving || pendingLeadId === null}
              onClick={handleLeadChange}
            >
              {isSaving ? "Saving..." : "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
