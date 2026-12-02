"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  inviteTaskCollaboratorAction,
  removeTaskCollaboratorAction,
} from "@/services/invite.service";
import Link from "next/link";
import { UserPlus, X, AlertCircle, Clock } from "lucide-react";
import type { InviteStatus, TaskStatus } from "@prisma/client";

interface CollaboratorItem {
  id: string;
  status: InviteStatus;
  user: {
    id: string;
    full_name: string;
    username: string;
    role: string;
  };
  invited_by: {
    id: string;
    full_name: string;
  };
  cloned_task?: {
    id: string;
    task_code: string;
    status: TaskStatus;
  } | null;
}

interface WorkspaceUserOption {
  id: string;
  full_name: string;
  username: string;
  role: string;
}

interface TaskCollaboratorsSectionProps {
  taskId: string;
  primaryAssigneeId: string | null;
  collaborators: CollaboratorItem[];
  projectMemberIds: string[];
  allUsers: WorkspaceUserOption[];
  canManageInvites: boolean;
  currentUserId?: string;
}

export function TaskCollaboratorsSection({
  taskId,
  primaryAssigneeId,
  collaborators,
  projectMemberIds,
  allUsers,
  canManageInvites,
  currentUserId,
}: TaskCollaboratorsSectionProps) {
  const router = useRouter();
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const accepted = collaborators.filter((c) => c.status === "ACCEPTED");
  const pending = collaborators.filter((c) => c.status === "PENDING");

  const unavailableUserIds = new Set([
    ...(primaryAssigneeId ? [primaryAssigneeId] : []),
    ...accepted.map((c) => c.user.id),
    ...pending.map((c) => c.user.id),
  ]);

  const invitableUsers = allUsers.filter((u) => !unavailableUserIds.has(u.id));
  const projectMemberSet = new Set(projectMemberIds);
  const projectUsers = invitableUsers.filter((u) => projectMemberSet.has(u.id));
  const externalUsers = invitableUsers.filter((u) => !projectMemberSet.has(u.id));

  const toggleUser = (uid: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleInvite = async () => {
    if (selectedUserIds.length === 0) return;
    setIsSubmitting(true);
    setError(null);
    try {
      for (const uid of selectedUserIds) {
        const res = await inviteTaskCollaboratorAction(taskId, uid);
        if (!res.success) {
          setError(res.error ?? "Failed to send invite");
          return;
        }
      }
      setSelectedUserIds([]);
      setIsInviteOpen(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send invite");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemove = async (collaboratorId: string) => {
    setIsSubmitting(true);
    try {
      await removeTaskCollaboratorAction(collaboratorId);
      router.refresh();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-fog font-medium">
          Collaborators ({accepted.length})
        </span>
        {canManageInvites && (
          <button
            type="button"
            onClick={() => {
              setError(null);
              setSelectedUserIds([]);
              setIsInviteOpen(true);
            }}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-electric-blue hover:underline cursor-pointer"
          >
            <UserPlus className="w-3 h-3" />
            Invite Member
          </button>
        )}
      </div>

      {accepted.length === 0 && pending.length === 0 ? (
        <span className="text-[11px] text-fog italic block">
          No collaborators added yet
        </span>
      ) : (
        <div className="space-y-1.5">
          {accepted.map((c) => {
            const canRemove = canManageInvites || c.user.id === currentUserId;
            return (
              <div
                key={c.id}
                className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-inputs bg-paper-mist/60 border border-ash/70"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-5 h-5 rounded-full bg-canvas-white border border-ash flex items-center justify-center text-[10px] font-semibold text-charcoal shrink-0">
                    {c.user.full_name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <span className="text-xs font-medium text-charcoal truncate block">
                      {c.user.full_name}
                    </span>
                    {c.cloned_task && (
                      <Link
                        href={`/tasks/${c.cloned_task.id}`}
                        className="text-[10px] font-mono text-electric-blue hover:underline block"
                      >
                        {c.cloned_task.task_code} &bull; {c.cloned_task.status.replace("_", " ")}
                      </Link>
                    )}
                  </div>
                </div>
                {canRemove && (
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => handleRemove(c.id)}
                    title="Remove collaborator"
                    className="text-fog hover:text-red-600 cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}

          {pending.map((c) => (
            <div
              key={c.id}
              className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-inputs bg-amber-50/50 border border-amber-200/80"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <Clock className="w-3 h-3 text-amber-600 shrink-0" />
                <span className="text-xs text-charcoal truncate">{c.user.full_name}</span>
                <Badge variant="warning" className="text-[9px] px-1.5 py-0">
                  Pending
                </Badge>
              </div>
              {canManageInvites && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleRemove(c.id)}
                  title="Revoke invite"
                  className="text-fog hover:text-red-600 cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <Dialog open={isInviteOpen} onOpenChange={setIsInviteOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">
              Invite Collaborator to Task
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            {error && (
              <div className="p-2.5 rounded-inputs bg-red-50 border border-red-200 text-red-800 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                <span>{error}</span>
              </div>
            )}

            <p className="text-steel">
              Invite a project member or any cross-project workspace member. They will
              receive a notification to accept or decline.
            </p>

            <div className="space-y-1.5">
              <label className="font-medium text-charcoal block">
                Select Members ({selectedUserIds.length} selected)
              </label>
              <div className="max-h-56 overflow-y-auto border border-ash rounded-cards p-2 space-y-2 bg-paper-mist/30">
                {invitableUsers.length === 0 ? (
                  <p className="text-[11px] text-fog italic py-2 text-center">
                    All workspace members are already invited or assigned.
                  </p>
                ) : (
                  <>
                    {projectUsers.length > 0 && (
                      <div className="space-y-1">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-steel px-1 block">
                          Project Members
                        </span>
                        {projectUsers.map((u) => (
                          <label
                            key={u.id}
                            className="flex items-center justify-between px-2 py-1.5 rounded hover:bg-canvas-white cursor-pointer select-none"
                          >
                            <span className="flex items-center gap-2 text-charcoal">
                              <input
                                type="checkbox"
                                checked={selectedUserIds.includes(u.id)}
                                onChange={() => toggleUser(u.id)}
                                className="rounded border-ash"
                              />
                              <span>{u.full_name}</span>
                              <span className="text-[10px] text-fog">(@{u.username})</span>
                            </span>
                            <span className="text-[10px] text-fog uppercase">
                              {u.role.replace("_", " ")}
                            </span>
                          </label>
                        ))}
                      </div>
                    )}
                    {externalUsers.length > 0 && (
                      <div className="space-y-1">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-steel px-1 block">
                          {projectUsers.length > 0 ? "Other Workspace Members" : "Workspace Members"}
                        </span>
                        {externalUsers.map((u) => (
                          <label
                            key={u.id}
                            className="flex items-center justify-between px-2 py-1.5 rounded hover:bg-canvas-white cursor-pointer select-none"
                          >
                            <span className="flex items-center gap-2 text-charcoal">
                              <input
                                type="checkbox"
                                checked={selectedUserIds.includes(u.id)}
                                onChange={() => toggleUser(u.id)}
                                className="rounded border-ash"
                              />
                              <span>{u.full_name}</span>
                              <span className="text-[10px] text-fog">(@{u.username})</span>
                            </span>
                            <span className="text-[10px] text-fog uppercase">
                              {u.role.replace("_", " ")}
                            </span>
                          </label>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsInviteOpen(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={handleInvite}
              disabled={isSubmitting || selectedUserIds.length === 0}
            >
              {isSubmitting
                ? "Sending..."
                : `Send Invite${selectedUserIds.length > 1 ? `s (${selectedUserIds.length})` : ""}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
