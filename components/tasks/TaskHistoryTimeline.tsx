import { Badge } from "@/components/ui/badge";
import { ArrowRight, Clock, History, Activity } from "lucide-react";
import type { TaskStatus, UserRole } from "@prisma/client";

interface StatusHistoryRecord {
  id: string;
  previous_status: TaskStatus;
  new_status: TaskStatus;
  reason: string;
  created_at: Date | string;
  changed_by: {
    id: string;
    full_name: string;
    username: string;
    role?: UserRole;
  };
}

interface ActivityLogRecord {
  id: string;
  activity_type: string;
  description: string;
  previous_value: string | null;
  new_value: string | null;
  reason: string | null;
  created_at: Date | string;
  user: {
    id: string;
    full_name: string;
    username: string;
    role: UserRole;
  };
}

interface TaskHistoryTimelineProps {
  history: StatusHistoryRecord[];
  activityLogs?: ActivityLogRecord[];
  taskCreatedAt?: Date | string;
  currentStatus?: TaskStatus;
  isDetailed?: boolean;
}

function formatDuration(ms: number): string {
  if (ms < 0) return "0s";
  const totalSeconds = Math.floor(ms / 1000);
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const totalMinutes = Math.floor(totalSeconds / 60);
  if (totalMinutes < 60) return `${totalMinutes}m`;
  const totalHours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (totalHours < 24) return mins > 0 ? `${totalHours}h ${mins}m` : `${totalHours}h`;
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
}

function formatExactDateTime(date: Date | string): string {
  return new Date(date).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
}

export function TaskHistoryTimeline({
  history,
  activityLogs = [],
  taskCreatedAt,
  currentStatus,
  isDetailed = false,
}: TaskHistoryTimelineProps) {
  // History comes in DESC order; compute duration spent in previous stage by comparing with the prior chronological transition or taskCreatedAt
  const chronologicalHistory = [...history].reverse();
  const durationById: Record<string, string> = {};

  chronologicalHistory.forEach((record, index) => {
    const currentTs = new Date(record.created_at).getTime();
    const prevTs =
      index > 0
        ? new Date(chronologicalHistory[index - 1].created_at).getTime()
        : taskCreatedAt
        ? new Date(taskCreatedAt).getTime()
        : null;

    if (prevTs !== null && !Number.isNaN(prevTs)) {
      durationById[record.id] = formatDuration(currentTs - prevTs);
    }
  });

  const nowMs = Date.now();
  const createdMs = taskCreatedAt ? new Date(taskCreatedAt).getTime() : null;
  const lastTransitionMs =
    history.length > 0 ? new Date(history[0].created_at).getTime() : createdMs;

  const totalElapsed = createdMs ? formatDuration(nowMs - createdMs) : null;
  const currentStageDuration = lastTransitionMs
    ? formatDuration(nowMs - lastTransitionMs)
    : null;

  // For detailed view (Scrum Master & Manager), merge non-status activity logs with status history
  const extraActivities = isDetailed
    ? activityLogs.filter((log) => log.activity_type !== "TASK_STATUS_CHANGED")
    : [];

  type TimelineItem =
    | { kind: "STATUS"; ts: number; data: StatusHistoryRecord }
    | { kind: "ACTIVITY"; ts: number; data: ActivityLogRecord };

  const mergedItems: TimelineItem[] = [
    ...history.map((h) => ({
      kind: "STATUS" as const,
      ts: new Date(h.created_at).getTime(),
      data: h,
    })),
    ...extraActivities.map((a) => ({
      kind: "ACTIVITY" as const,
      ts: new Date(a.created_at).getTime(),
      data: a,
    })),
  ].sort((a, b) => b.ts - a.ts);

  if (mergedItems.length === 0) {
    return (
      <div className="py-8 text-center text-xs text-fog border border-dashed border-ash rounded-cards">
        <History className="w-5 h-5 mx-auto mb-2 text-fog/70" />
        No status transitions or activity recorded yet.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {isDetailed && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3 rounded-cards bg-paper-mist/50 border border-ash/70">
            <span className="text-[11px] font-medium text-steel block">
              Total Status Transitions
            </span>
            <span className="text-lg font-semibold text-charcoal">{history.length}</span>
          </div>
          {currentStageDuration && (
            <div className="p-3 rounded-cards bg-paper-mist/50 border border-ash/70">
              <span className="text-[11px] font-medium text-steel block">
                Time in Current Status{currentStatus ? ` (${currentStatus.replace("_", " ")})` : ""}
              </span>
              <span className="text-lg font-semibold text-charcoal">
                {currentStageDuration}
              </span>
            </div>
          )}
          {totalElapsed && (
            <div className="p-3 rounded-cards bg-paper-mist/50 border border-ash/70">
              <span className="text-[11px] font-medium text-steel block">
                Total Task Age
              </span>
              <span className="text-lg font-semibold text-charcoal">{totalElapsed}</span>
            </div>
          )}
        </div>
      )}

      <div className="relative pl-6 space-y-5 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-px before:bg-ash">
        {mergedItems.map((item) => {
          if (item.kind === "STATUS") {
            const record = item.data;
            const stepDuration = durationById[record.id];

            return (
              <div key={`status-${record.id}`} className="relative group text-left">
                <span className="absolute -left-6 top-1 w-2.5 h-2.5 rounded-full bg-paper-mist border-2 border-electric-blue" />

                <div className="flex items-center justify-between gap-2 flex-wrap mb-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge variant="outline" className="text-[10px]">
                      {record.previous_status.replace("_", " ")}
                    </Badge>
                    <ArrowRight className="w-3 h-3 text-fog" />
                    <Badge variant="default" className="text-[10px] font-semibold">
                      {record.new_status.replace("_", " ")}
                    </Badge>

                    <span className="text-xs text-steel font-medium">
                      by {record.changed_by.full_name}
                    </span>
                    {isDetailed && (
                      <>
                        <span className="text-[11px] text-fog">
                          @{record.changed_by.username}
                        </span>
                        {record.changed_by.role && (
                          <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                            {record.changed_by.role.replace("_", " ")}
                          </Badge>
                        )}
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-[11px] text-fog">
                    {stepDuration && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-tags bg-blue-50 text-blue-700 border border-blue-200 font-medium">
                        <Clock className="w-3 h-3" />
                        {stepDuration} in {record.previous_status.replace("_", " ")}
                      </span>
                    )}
                    <span>{formatExactDateTime(record.created_at)}</span>
                  </div>
                </div>

                <div className="p-3 rounded-cards bg-paper-mist/70 border border-ash/60 text-xs text-charcoal">
                  <span className="font-medium text-steel block mb-0.5">Explanation:</span>
                  <p className="whitespace-pre-wrap">{record.reason}</p>
                </div>
              </div>
            );
          }

          const log = item.data;
          return (
            <div key={`act-${log.id}`} className="relative group text-left">
              <span className="absolute -left-6 top-1 w-2.5 h-2.5 rounded-full bg-paper-mist border-2 border-steel" />

              <div className="flex items-center justify-between gap-2 flex-wrap mb-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-tags bg-paper-mist border border-ash text-steel">
                    <Activity className="w-3 h-3" />
                    {log.activity_type.replaceAll("_", " ")}
                  </span>
                  <span className="text-xs text-steel font-medium">
                    by {log.user.full_name}
                  </span>
                  <span className="text-[11px] text-fog">@{log.user.username}</span>
                  <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                    {log.user.role.replace("_", " ")}
                  </Badge>
                </div>
                <span className="text-[11px] text-fog">
                  {formatExactDateTime(log.created_at)}
                </span>
              </div>

              <div className="p-2.5 rounded-cards bg-canvas-white border border-ash/70 text-xs text-charcoal space-y-1">
                <p>{log.description}</p>
                {(log.previous_value || log.new_value) && (
                  <div className="flex items-center gap-2 text-[11px] text-steel">
                    {log.previous_value && (
                      <span className="px-1.5 py-0.5 rounded bg-paper-mist border border-ash/60">
                        From: {log.previous_value}
                      </span>
                    )}
                    {log.new_value && (
                      <span className="px-1.5 py-0.5 rounded bg-paper-mist border border-ash/60">
                        To: {log.new_value}
                      </span>
                    )}
                  </div>
                )}
                {log.reason && (
                  <p className="text-[11px] text-steel italic">Reason: {log.reason}</p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
