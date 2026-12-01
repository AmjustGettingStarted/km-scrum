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
}

export function DraggableTaskCard({
  task,
  onOpenStatusModal,
  isDragDisabled = false,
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
    <button
      type="button"
      {...attributes}
      {...listeners}
      className="p-0.5 -ml-1 rounded text-fog hover:text-charcoal hover:bg-paper-mist cursor-grab active:cursor-grabbing transition-colors shrink-0"
      title="Drag to reorder or move status"
      aria-label="Drag to reorder or move status"
    >
      <GripVertical className="w-3.5 h-3.5" />
    </button>
  ) : null;

  return (
    <div ref={setNodeRef} style={style}>
      <TaskCard
        task={task}
        onOpenStatusModal={onOpenStatusModal}
        dragHandle={dragHandle}
      />
    </div>
  );
}
