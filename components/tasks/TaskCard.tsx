import type { ReactNode } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { TaskAssigneeSelect } from "@/components/tasks/TaskAssigneeSelect";
import { formatDate } from "@/lib/utils";
import { Calendar } from "lucide-react";
import type { TaskPriority, TaskStatus } from "@prisma/client";

interface TaskCardProps {
  task: {
    id: string;
    task_code: string;
    title: string;
    description: string;
    priority: TaskPriority;
    status: TaskStatus;
    scheduled_date: Date | string;
    is_carried_over?: boolean;
    carry_over_count?: number;
    assigned_to?: {
      id: string;
      full_name: string;
    } | null;
  };
  onOpenStatusModal?: (task: TaskCardProps["task"]) => void;
  dragHandle?: ReactNode;
  developers?: { id: string; full_name: string }[];
  canReassign?: boolean;
}

export function TaskCard({
  task,
  onOpenStatusModal,
  dragHandle,
  developers = [],
  canReassign = false,
}: TaskCardProps) {
  const priorityVariant =
    task.priority === "CRITICAL"
      ? "danger"
      : task.priority === "HIGH"
      ? "warning"
      : task.priority === "MEDIUM"
      ? "blue"
      : "outline";

  return (
    <div className="rounded-cards border border-ash bg-canvas-white shadow-subtle p-3.5 hover:border-smoke transition-all group select-none">
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {dragHandle}
          <Link
            href={`/tasks/${task.id}`}
            className="font-mono text-xs font-semibold text-charcoal hover:text-electric-blue transition-colors truncate"
          >
            {task.task_code}
          </Link>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {task.is_carried_over && (
            <Badge
              variant="warning"
              className="text-[10px] px-1.5 py-0"
              title="Carried over from previous monthly cycle"
            >
              Carry Over{task.carry_over_count && task.carry_over_count > 1 ? ` ×${task.carry_over_count}` : ""}
            </Badge>
          )}
          <Badge variant={priorityVariant} className="text-[10px] px-2 py-0 shrink-0">
            {task.priority}
          </Badge>
        </div>
      </div>

      <Link href={`/tasks/${task.id}`} className="block">
        <h4 className="text-sm font-medium text-charcoal leading-snug line-clamp-2 group-hover:text-electric-blue transition-colors mb-2.5">
          {task.title}
        </h4>
      </Link>

      <div className="flex items-center justify-between pt-2.5 border-t border-ash/60 text-xs text-steel">
        <div className="flex items-center gap-1.5">
          <Calendar className="w-3 h-3 text-fog" />
          <span className="text-[11px]">{formatDate(task.scheduled_date)}</span>
        </div>

        <TaskAssigneeSelect
          taskId={task.id}
          currentAssigneeId={task.assigned_to?.id ?? null}
          currentAssigneeName={task.assigned_to?.full_name ?? null}
          developers={developers}
          canReassign={canReassign}
          compact
        />
      </div>

      {onOpenStatusModal && (
        <div className="mt-2.5 pt-2 border-t border-ash/40 flex justify-end">
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => onOpenStatusModal(task)}
            className="text-[11px] font-medium text-electric-blue hover:underline cursor-pointer"
          >
            Update status &rarr;
          </button>
        </div>
      )}
    </div>
  );
}
