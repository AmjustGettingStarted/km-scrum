"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { TaskCard } from "@/components/tasks/TaskCard";
import type { BoardTask } from "@/components/tasks/TaskBoardView";
import { GripVertical } from "lucide-react";

interface DraggableTaskCardProps {
  task: BoardTask;
  onOpenStatusModal?: (task: BoardTask) => void;
  isDragDisabled?: boolean;
  developers?: { id: string; full_name: string }[];
  canReassign?: boolean;
}

export function DraggableTaskCard({
  task,
  onOpenStatusModal,
  isDragDisabled = false,
  developers = [],
  canReassign = false,
}: DraggableTaskCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: task.id,
    data: { task },
    disabled: isDragDisabled,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.35 : 1,
  };

  const dragHandle = !isDragDisabled ? (
    <span
      className="p-0.5 -ml-1 rounded text-fog group-hover:text-charcoal transition-colors shrink-0"
      title="Drag card to reorder or move status"
      aria-hidden="true"
    >
      <GripVertical className="w-3.5 h-3.5" />
    </span>
  ) : null;

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...(!isDragDisabled ? attributes : {})}
      {...(!isDragDisabled ? listeners : {})}
      className={!isDragDisabled ? "cursor-grab active:cursor-grabbing touch-none" : undefined}
    >
      <TaskCard
        task={task}
        onOpenStatusModal={onOpenStatusModal}
        dragHandle={dragHandle}
        developers={developers}
        canReassign={canReassign}
      />
    </div>
  );
}
