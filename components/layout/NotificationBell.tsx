"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Bell, Check, X, UserPlus, FolderKanban } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
} from "@/components/ui/dropdown-menu";
import {
  getNotificationsAction,
  markNotificationAsReadAction,
} from "@/services/notification.service";
import {
  getMyPendingInvitesAction,
  respondToProjectInviteAction,
  respondToTaskInviteAction,
} from "@/services/invite.service";

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  link: string | null;
  is_read: boolean;
  created_at: Date | string;
}

interface PendingTaskInvite {
  id: string;
  task: { id: string; task_code: string; title: string };
  invited_by: { full_name: string };
}

interface PendingProjectInvite {
  id: string;
  project: { id: string; code: string; name: string; color: string };
  invited_by: { full_name: string };
}

export function NotificationBell({
  initialNotifications = [],
}: {
  initialNotifications?: NotificationItem[];
}) {
  const router = useRouter();
  const [notifications, setNotifications] =
    useState<NotificationItem[]>(initialNotifications);
  const [taskInvites, setTaskInvites] = useState<PendingTaskInvite[]>([]);
  const [projectInvites, setProjectInvites] = useState<PendingProjectInvite[]>([]);
  const [busyInviteId, setBusyInviteId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [notifs, invites] = await Promise.all([
        getNotificationsAction(),
        getMyPendingInvitesAction(),
      ]);
      setNotifications(notifs);
      setTaskInvites(invites.taskInvites);
      setProjectInvites(invites.projectInvites);
    } catch {
      // Ignore if unauthenticated
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const totalPendingInvites = taskInvites.length + projectInvites.length;
  const badgeCount = unreadCount + totalPendingInvites;

  const handleMarkAsRead = async (id: string) => {
    try {
      await markNotificationAsReadAction(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
      );
    } catch {
      // Ignore
    }
  };

  const handleTaskInvite = async (inviteId: string, accept: boolean) => {
    setBusyInviteId(inviteId);
    try {
      const res = await respondToTaskInviteAction(inviteId, accept);
      if (res.success) {
        setTaskInvites((prev) => prev.filter((i) => i.id !== inviteId));
        router.refresh();
      }
    } finally {
      setBusyInviteId(null);
    }
  };

  const handleProjectInvite = async (inviteId: string, accept: boolean) => {
    setBusyInviteId(inviteId);
    try {
      const res = await respondToProjectInviteAction(inviteId, accept);
      if (res.success) {
        setProjectInvites((prev) => prev.filter((i) => i.id !== inviteId));
        router.refresh();
      }
    } finally {
      setBusyInviteId(null);
    }
  };

  return (
    <DropdownMenu onOpenChange={(open) => open && loadData()}>
      <DropdownMenuTrigger asChild>
        <button className="text-steel hover:text-charcoal p-1.5 rounded-inputs transition-colors relative cursor-pointer">
          <Bell className="w-4 h-4" />
          {badgeCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-electric-blue text-white text-[9px] font-semibold flex items-center justify-center">
              {badgeCount > 9 ? "9+" : badgeCount}
            </span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 p-2">
        <div className="flex items-center justify-between pb-2 border-b border-ash px-1">
          <span className="text-xs font-semibold text-charcoal">
            Notifications &amp; Invites
          </span>
          <span className="text-[10px] text-fog font-medium">
            {totalPendingInvites > 0 ? `${totalPendingInvites} invites • ` : ""}
            {unreadCount} unread
          </span>
        </div>

        {/* Pending Invites Section */}
        {totalPendingInvites > 0 && (
          <div className="py-1.5 border-b border-ash space-y-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-indigo-700 px-1 block">
              Pending Invites
            </span>

            {taskInvites.map((inv) => (
              <div
                key={inv.id}
                className="p-2 rounded-inputs bg-indigo-50/50 border border-indigo-200/80 text-xs space-y-1.5"
              >
                <div className="flex items-start gap-1.5">
                  <UserPlus className="w-3.5 h-3.5 text-indigo-600 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <span className="font-semibold text-charcoal block truncate">
                      Task: {inv.task.task_code} — {inv.task.title}
                    </span>
                    <span className="text-[11px] text-steel">
                      Invited by {inv.invited_by.full_name}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busyInviteId === inv.id}
                    onClick={() => handleTaskInvite(inv.id, true)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-midnight-ink text-white text-[11px] font-medium hover:opacity-90 cursor-pointer disabled:opacity-50"
                  >
                    <Check className="w-3 h-3" /> Accept
                  </button>
                  <button
                    type="button"
                    disabled={busyInviteId === inv.id}
                    onClick={() => handleTaskInvite(inv.id, false)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-ash bg-canvas-white text-steel text-[11px] font-medium hover:text-red-600 cursor-pointer disabled:opacity-50"
                  >
                    <X className="w-3 h-3" /> Decline
                  </button>
                </div>
              </div>
            ))}

            {projectInvites.map((inv) => (
              <div
                key={inv.id}
                className="p-2 rounded-inputs bg-emerald-50/50 border border-emerald-200/80 text-xs space-y-1.5"
              >
                <div className="flex items-start gap-1.5">
                  <FolderKanban className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <span className="font-semibold text-charcoal block truncate">
                      Project: {inv.project.name} ({inv.project.code})
                    </span>
                    <span className="text-[11px] text-steel">
                      Invited by {inv.invited_by.full_name}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busyInviteId === inv.id}
                    onClick={() => handleProjectInvite(inv.id, true)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-midnight-ink text-white text-[11px] font-medium hover:opacity-90 cursor-pointer disabled:opacity-50"
                  >
                    <Check className="w-3 h-3" /> Accept
                  </button>
                  <button
                    type="button"
                    disabled={busyInviteId === inv.id}
                    onClick={() => handleProjectInvite(inv.id, false)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-ash bg-canvas-white text-steel text-[11px] font-medium hover:text-red-600 cursor-pointer disabled:opacity-50"
                  >
                    <X className="w-3 h-3" /> Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="divide-y divide-ash/60 max-h-60 overflow-y-auto py-1">
          {notifications.length === 0 ? (
            <div className="py-5 text-center text-xs text-fog italic">
              No notifications at this time.
            </div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={`p-2 rounded-inputs text-xs transition-colors ${
                  n.is_read ? "opacity-75" : "bg-blue-50/50 font-medium"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-semibold text-charcoal block">{n.title}</span>
                    <p className="text-[11px] text-steel line-clamp-2 mt-0.5">{n.message}</p>
                  </div>
                  {!n.is_read && (
                    <button
                      type="button"
                      onClick={() => handleMarkAsRead(n.id)}
                      className="p-1 text-fog hover:text-electric-blue cursor-pointer"
                      title="Mark as read"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                {n.link && (
                  <Link
                    href={n.link}
                    className="text-[10px] text-electric-blue hover:underline block mt-1"
                  >
                    View details &rarr;
                  </Link>
                )}
              </div>
            ))
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
