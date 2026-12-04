"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Crown, Clock, UserPlus, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownSelect } from "@/components/ui/dropdown-select";
import { updateProjectTeamAction } from "@/services/project.service";
import { inviteProjectMemberAction, revokeProjectInviteAction } from "@/services/invite.service";

type TeamUser = { id: string; full_name: string; username: string; role: string };

type TeamProject = {
  id: string;
  name: string;
  lead_id: string | null;
  lead: TeamUser | null;
  members: { user: TeamUser }[];
  invites: { id: string; user: TeamUser }[];
  canManageTeam: boolean;
  canInviteMembers: boolean;
};

export function ProjectTeamManagement({
  project,
  allUsers,
  projectLeads,
}: {
  project: TeamProject;
  allUsers: TeamUser[];
  projectLeads: TeamUser[];
}) {
  const router = useRouter();
  const [leadId, setLeadId] = useState(project.lead_id ?? "");
  const [pendingLeadId, setPendingLeadId] = useState<string | null>(null);
  const [confirmLeadChange, setConfirmLeadChange] = useState(false);
  const [selectedMemberIds, setSelectedMemberIds] = useState(() => project.members.map(({ user }) => user.id));
  const [inviteUserIds, setInviteUserIds] = useState<string[]>([]);
  const [membersOpen, setMembersOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const memberOrInvitedIds = new Set([
    ...project.members.map(({ user }) => user.id),
    ...project.invites.map(({ user }) => user.id),
  ]);
  const inviteableUsers = allUsers.filter((user) => !memberOrInvitedIds.has(user.id));

  const saveTeam = async (nextLeadId: string, nextMemberIds: string[]) => {
    const result = await updateProjectTeamAction({
      projectId: project.id,
      leadId: nextLeadId || null,
      memberIds: nextMemberIds,
    });
    if (!result.success) {
      setError(result.error ?? "Could not update the project team");
      return false;
    }
    setLeadId(nextLeadId);
    router.refresh();
    return true;
  };

  const confirmTeamLead = async () => {
    if (pendingLeadId === null) return;
    setIsSaving(true);
    setError(null);
    try {
      if (await saveTeam(pendingLeadId, project.members.map(({ user }) => user.id))) {
        setConfirmLeadChange(false);
        setPendingLeadId(null);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const saveMembers = async () => {
    setIsSaving(true);
    setError(null);
    try {
      if (await saveTeam(leadId, selectedMemberIds)) setMembersOpen(false);
    } finally {
      setIsSaving(false);
    }
  };

  const sendInvites = async () => {
    if (!inviteUserIds.length) return;
    setIsSaving(true);
    setError(null);
    try {
      for (const userId of inviteUserIds) {
        const result = await inviteProjectMemberAction(project.id, userId);
        if (!result.success) {
          setError(result.error ?? "Could not send project invite");
          return;
        }
      }
      setInviteOpen(false);
      setInviteUserIds([]);
      router.refresh();
    } finally {
      setIsSaving(false);
    }
  };

  const revokeInvite = async (inviteId: string) => {
    setIsSaving(true);
    setError(null);
    try {
      const result = await revokeProjectInviteAction(inviteId);
      if (!result.success) {
        setError(result.error ?? "Could not revoke project invite");
        return;
      }
      router.refresh();
    } finally {
      setIsSaving(false);
    }
  };

  const toggleMember = (userId: string) => {
    setSelectedMemberIds((current) => current.includes(userId)
      ? current.filter((id) => id !== userId)
      : [...current, userId]);
  };

  const toggleInvite = (userId: string) => {
    setInviteUserIds((current) => current.includes(userId)
      ? current.filter((id) => id !== userId)
      : [...current, userId]);
  };

  return (
    <>
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-steel">
              <Crown className="h-3.5 w-3.5 text-amber-600" /> Team Lead
            </h2>
          </div>
          {project.canManageTeam ? (
            <DropdownSelect
              value={leadId}
              disabled={isSaving}
              onChange={(event) => {
                if (event.target.value !== leadId) {
                  setPendingLeadId(event.target.value);
                  setError(null);
                  setConfirmLeadChange(true);
                }
              }}
              aria-label="Project team lead"
              className="h-9 w-full text-sm"
            >
              <option value="">No Lead Assigned</option>
              {projectLeads.map((lead) => (
                <option key={lead.id} value={lead.id}>
                  {lead.full_name} (@{lead.username}) — {lead.role === "SCRUM_MASTER" ? "Scrum Master" : "Developer"}
                </option>
              ))}
            </DropdownSelect>
          ) : (
            <p className="text-sm font-medium text-charcoal">
              {project.lead?.full_name ?? <span className="italic text-fog">No lead assigned</span>}
              {project.lead && <span className="ml-1 text-xs font-normal text-fog">(@{project.lead.username})</span>}
            </p>
          )}
        </Card>

        <Card className="p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-steel">
              <Users className="h-3.5 w-3.5" /> Members ({project.members.length})
            </h2>
            <div className="flex gap-3">
              {project.canInviteMembers && (
                <button type="button" onClick={() => { setError(null); setInviteUserIds([]); setInviteOpen(true); }} className="text-xs font-medium text-electric-blue hover:underline">
                  <UserPlus className="mr-1 inline h-3.5 w-3.5" /> Invite
                </button>
              )}
              {project.canManageTeam && (
                <button type="button" onClick={() => { setError(null); setSelectedMemberIds(project.members.map(({ user }) => user.id)); setMembersOpen(true); }} className="text-xs font-medium text-steel hover:text-charcoal hover:underline">
                  Manage
                </button>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {project.members.length === 0 && project.invites.length === 0 ? (
              <span className="text-xs italic text-fog">No members assigned yet</span>
            ) : (
              <>
                {project.members.map(({ user }) => (
                  <span key={user.id} className="rounded-tags border border-ash bg-paper-mist px-2 py-1 text-[11px] text-charcoal">
                    {user.full_name}{project.lead?.id === user.id ? " · Lead" : ""}
                  </span>
                ))}
                {project.invites.map((invite) => (
                  <span key={invite.id} className="inline-flex items-center gap-1 rounded-tags border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] text-amber-800">
                    <Clock className="h-3 w-3" /> {invite.user.full_name} (Pending)
                    {project.canInviteMembers && (
                      <button type="button" onClick={() => revokeInvite(invite.id)} disabled={isSaving} aria-label={`Revoke invite for ${invite.user.full_name}`} className="ml-0.5 hover:text-red-600">
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </span>
                ))}
              </>
            )}
          </div>
          {error && <p role="alert" className="mt-2 text-xs text-red-700">{error}</p>}
        </Card>
      </div>

      <Dialog open={inviteOpen} onOpenChange={(open) => !isSaving && setInviteOpen(open)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Invite members to {project.name}</DialogTitle>
            <DialogDescription>They can accept or decline the invite from their notification bell.</DialogDescription>
          </DialogHeader>
          <div className="max-h-64 overflow-y-auto rounded-cards border border-ash bg-paper-mist/30 p-2">
            {inviteableUsers.length ? inviteableUsers.map((user) => (
              <label key={user.id} className="flex cursor-pointer items-center justify-between rounded px-2 py-1.5 text-xs hover:bg-canvas-white">
                <span className="flex items-center gap-2 text-charcoal">
                  <input type="checkbox" checked={inviteUserIds.includes(user.id)} onChange={() => toggleInvite(user.id)} />
                  {user.full_name} <span className="text-[10px] text-fog">(@{user.username})</span>
                </span>
                <span className="text-[10px] uppercase text-fog">{user.role.replace("_", " ")}</span>
              </label>
            )) : <p className="py-3 text-center text-xs italic text-fog">Everyone is already a member or has a pending invite.</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => setInviteOpen(false)} disabled={isSaving}>Cancel</Button>
            <Button type="button" size="sm" onClick={sendInvites} disabled={isSaving || inviteUserIds.length === 0}>{isSaving ? "Sending..." : `Send Invite${inviteUserIds.length === 1 ? "" : `s (${inviteUserIds.length})`}`}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={membersOpen} onOpenChange={(open) => !isSaving && setMembersOpen(open)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Manage members — {project.name}</DialogTitle>
            <DialogDescription>Select the users who belong to this project. The project lead is included automatically.</DialogDescription>
          </DialogHeader>
          <div className="max-h-64 overflow-y-auto rounded-cards border border-ash bg-paper-mist/30 p-2">
            {allUsers.map((user) => {
              const checked = selectedMemberIds.includes(user.id) || leadId === user.id;
              return (
                <label key={user.id} className="flex cursor-pointer items-center justify-between rounded px-2 py-1.5 text-xs hover:bg-canvas-white">
                  <span className="flex items-center gap-2 text-charcoal">
                    <input type="checkbox" checked={checked} disabled={leadId === user.id} onChange={() => toggleMember(user.id)} />
                    {user.full_name}
                  </span>
                  <span className="text-[10px] uppercase text-fog">{user.role.replace("_", " ")}</span>
                </label>
              );
            })}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => setMembersOpen(false)} disabled={isSaving}>Cancel</Button>
            <Button type="button" size="sm" onClick={saveMembers} disabled={isSaving}>{isSaving ? "Saving..." : "Save Members"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmLeadChange} onOpenChange={(open) => { if (!isSaving) { setConfirmLeadChange(open); if (!open) setPendingLeadId(null); } }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Confirm project lead change</DialogTitle>
            <DialogDescription>
              Change the lead for {project.name} to {pendingLeadId
                ? projectLeads.find((lead) => lead.id === pendingLeadId)?.full_name ?? "the selected user"
                : "No Lead Assigned"}?
            </DialogDescription>
          </DialogHeader>
          {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" disabled={isSaving} onClick={() => { setConfirmLeadChange(false); setPendingLeadId(null); }}>Cancel</Button>
            <Button type="button" size="sm" disabled={isSaving || pendingLeadId === null} onClick={confirmTeamLead}>{isSaving ? "Saving..." : "Confirm"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
