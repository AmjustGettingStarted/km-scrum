"use client";

import { useState } from "react";
import {
  DndContext,
  rectIntersection,
  pointerWithin,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragOverlay,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { useDroppable } from "@dnd-kit/core";
import { DraggableTaskCard } from "@/components/tasks/DraggableTaskCard";
import { TaskCard } from "@/components/tasks/TaskCard";
import { StatusChangeModal } from "@/components/tasks/StatusChangeModal";
import { reorderTaskAction } from "@/services/task.service";
import type { TaskPriority, TaskStatus } from "@prisma/client";

const COLUMNS: { key: TaskStatus; label: string; accentColor: string }[] = [
  { key: "TO_DO", label: "To Do", accentColor: "bg-steel" },
  { key: "PENDING", label: "Pending", accentColor: "bg-amber-500" },
  { key: "IN_PROGRESS", label: "In Progress", accentColor: "bg-electric-blue" },
  { key: "COMPLETED", label: "Completed", accentColor: "bg-emerald-600" },
  { key: "TESTING", label: "Testing", accentColor: "bg-purple-600" },
  { key: "RELEASED", label: "Released", accentColor: "bg-indigo-600" },
];

export interface BoardTask {
  id: string;
  task_code: string;
  title: string;
  description: string;
  priority: TaskPriority;
  status: TaskStatus;
  scheduled_date: Date | string;
  order_index?: number;
  is_carried_over?: boolean;
  carry_over_count?: number;
  assigned_to?: {
    id: string;
    full_name: string;
  } | null;
}

interface TaskBoardViewProps {
  tasks: BoardTask[];
  userRole?: "MANAGER" | "SCRUM_MASTER" | "DEVELOPER";
  developers?: { id: string; full_name: string }[];
}

function DroppableColumn({
  column,
  tasks,
  onOpenStatusModal,
  isDragDisabled,
  developers,
  canReassign,
}: {
  column: typeof COLUMNS[0];
  tasks: BoardTask[];
  onOpenStatusModal: (task: BoardTask) => void;
  isDragDisabled: boolean;
  developers: { id: string; full_name: string }[];
  canReassign: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: column.key,
  });

  return (
    <div
      ref={setNodeRef}
      className={`w-72 shrink-0 flex flex-col rounded-cards border p-3 select-none transition-colors ${
        isOver
          ? "bg-blue-50/40 border-electric-blue/60"
          : "bg-paper-mist/50 border-ash"
      }`}
    >
      {/* Column Header */}
      <div className="flex items-center justify-between px-1.5 pb-3">
        <div className="flex items-center gap-2">
          <span className={`w-2 h-2 rounded-full ${column.accentColor}`}></span>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-charcoal">
            {column.label}
          </h3>
        </div>
        <span className="text-xs font-medium text-fog px-1.5 py-0.5 rounded-tags bg-canvas-white border border-ash/60">
          {tasks.length}
        </span>
      </div>

      {/* Task Cards Container */}
      <SortableContext
        items={tasks.map((t) => t.id)}
        strategy={verticalListSortingStrategy}
      >
        <div className="flex-1 space-y-2.5 overflow-y-auto min-h-[120px]">
          {tasks.length === 0 ? (
            <div className="h-24 rounded-inputs border border-dashed border-ash/80 flex items-center justify-center text-xs text-fog italic">
              Drop tasks here
            </div>
          ) : (
            tasks.map((task) => (
              <DraggableTaskCard
                key={task.id}
                task={task}
                onOpenStatusModal={onOpenStatusModal}
                isDragDisabled={isDragDisabled}
                developers={developers}
                canReassign={canReassign}
              />
            ))
          )}
        </div>
      </SortableContext>
    </div>
  );
}

export function TaskBoardView({
  tasks,
  userRole = "DEVELOPER",
  developers = [],
}: TaskBoardViewProps) {
  const canReassign = userRole === "MANAGER" || userRole === "SCRUM_MASTER";
  const [activeTaskForModal, setActiveTaskForModal] = useState<BoardTask | null>(null);
  const [targetStatusPreselected, setTargetStatusPreselected] = useState<TaskStatus | undefined>(undefined);
  const [activeDragItem, setActiveDragItem] = useState<BoardTask | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 6,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const collisionDetection: CollisionDetection = (args) => {
    // Exclude the dragged card itself so it never collides with its own placeholder
    const filteredContainers = args.droppableContainers.filter(
      (c) => c.id !== args.active.id
    );
    const filteredArgs = { ...args, droppableContainers: filteredContainers };

    const pointerCollisions = pointerWithin(filteredArgs);
    if (pointerCollisions.length > 0) {
      // Prefer a task card if pointer is directly on one, otherwise use the column
      const cardCollision = pointerCollisions.find(
        (c) => !COLUMNS.some((col) => col.key === c.id)
      );
      return cardCollision ? [cardCollision] : [pointerCollisions[0]];
    }

    return rectIntersection(filteredArgs);
  };

  const allowedTargetStatuses: TaskStatus[] | undefined =
    userRole === "DEVELOPER"
      ? ["TO_DO", "IN_PROGRESS", "PENDING", "TESTING"]
      : undefined;

  const handleDragStart = (event: DragStartEvent) => {
    const task = tasks.find((t) => t.id === event.active.id);
    if (task) {
      setActiveDragItem(task);
    }
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveDragItem(null);

    if (!over) return;

    const activeId = active.id as string;
    const overId = over.id as string;

    const sourceTask = tasks.find((t) => t.id === activeId);
    if (!sourceTask) return;

    // Check if dropped directly on a column
    let destinationStatus: TaskStatus | null = null;
    const isColumn = COLUMNS.some((col) => col.key === overId);

    if (isColumn) {
      destinationStatus = overId as TaskStatus;
    } else {
      // Dropped on another task card; look up that task's status
      const targetTask = tasks.find((t) => t.id === overId);
      if (targetTask) {
        destinationStatus = targetTask.status;
      }
    }

    if (!destinationStatus) return;

    // If destination status is DIFFERENT from source task status:
    // INTERCEPT: Do not commit to DB immediately!
    // Open the mandatory explanation dialog pre-selected with the target status.
    if (destinationStatus !== sourceTask.status) {
      // If developer is dropping into RELEASED or COMPLETED, block early
      if (
        userRole === "DEVELOPER" &&
        (destinationStatus === "RELEASED" || destinationStatus === "COMPLETED")
      ) {
        alert("Marking tasks as Released or Completed requires Scrum Master or Manager approval.");
        return;
      }

      setTargetStatusPreselected(destinationStatus);
      setActiveTaskForModal(sourceTask);
      return;
    }

    // If dropped in the SAME column, handle reordering persistence (newest/highest on top)
    const columnTasks = tasks.filter((t) => t.status === sourceTask.status);
    const oldIndex = columnTasks.findIndex((t) => t.id === activeId);
    const newIndex = columnTasks.findIndex((t) => t.id === overId);

    if (oldIndex !== -1 && newIndex !== -1 && oldIndex !== newIndex) {
      const reordered = [...columnTasks];
      const [moved] = reordered.splice(oldIndex, 1);
      reordered.splice(newIndex, 0, moved);

      let newOrderIndex = 1000.0;
      if (newIndex === 0) {
        const nextItem = reordered[1];
        newOrderIndex = (nextItem?.order_index ?? 1000) + 1000;
      } else if (newIndex === reordered.length - 1) {
        const prevItem = reordered[reordered.length - 2];
        newOrderIndex = Math.max(1, (prevItem?.order_index ?? 1000) / 2);
      } else {
        const prevItem = reordered[newIndex - 1];
        const nextItem = reordered[newIndex + 1];
        const prevVal = prevItem?.order_index ?? 2000;
        const nextVal = nextItem?.order_index ?? 1000;
        newOrderIndex = (prevVal + nextVal) / 2;
      }

      await reorderTaskAction(activeId, newOrderIndex);
    }
  };

  return (
    <>
      <DndContext
        sensors={sensors}
        collisionDetection={collisionDetection}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        <div className="flex gap-4 overflow-x-auto pb-6 min-h-[calc(100vh-210px)] select-none">
          {COLUMNS.map((col) => {
            const colTasks = tasks.filter((t) => t.status === col.key);

            return (
              <DroppableColumn
                key={col.key}
                column={col}
                tasks={colTasks}
                onOpenStatusModal={(t) => {
                  setTargetStatusPreselected(undefined);
                  setActiveTaskForModal(t);
                }}
                isDragDisabled={false}
                developers={developers}
                canReassign={canReassign}
              />
            );
          })}
        </div>

        <DragOverlay>
          {activeDragItem ? (
            <div className="w-64 rotate-1 opacity-90 shadow-md">
              <TaskCard task={activeDragItem} />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      <StatusChangeModal
        task={activeTaskForModal}
        isOpen={Boolean(activeTaskForModal)}
        onClose={() => {
          setActiveTaskForModal(null);
          setTargetStatusPreselected(undefined);
        }}
        allowedTargetStatuses={
          targetStatusPreselected ? [targetStatusPreselected] : allowedTargetStatuses
        }
      />
    </>
  );
}
