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
import { ExportCsvModal } from "@/components/tasks/ExportCsvModal";
import { TaskFilterModal } from "@/components/tasks/TaskFilterModal";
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
  project?: {
    id: string;
    code: string;
    name: string;
    color: string;
  } | null;
  _count?: {
    attachments: number;
  };
  assigned_to?: {
    id: string;
    full_name: string;
  } | null;
  collaborators?: {
    user: {
      id: string;
      full_name: string;
      username: string;
    };
  }[];
}

interface TaskBoardViewProps {
  tasks: BoardTask[];
  userRole?: "MANAGER" | "SCRUM_MASTER" | "DEVELOPER";
  developers?: { id: string; full_name: string }[];
  projects?: { id: string; code: string; name: string; color: string }[];
  initialProjectId?: string;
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
  projects = [],
  initialProjectId = "ALL",
}: TaskBoardViewProps) {
  const canReassign = userRole === "MANAGER" || userRole === "SCRUM_MASTER";
  const todayStr = new Date().toISOString().split("T")[0];
  const [fromDate, setFromDate] = useState<string>(todayStr);
  const [toDate, setToDate] = useState<string>(todayStr);
  const [selectedStatuses, setSelectedStatuses] = useState<TaskStatus[]>([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>("ALL");
  const [selectedProjectId, setSelectedProjectId] = useState<string>(initialProjectId || "ALL");
  const [activeTaskForModal, setActiveTaskForModal] = useState<BoardTask | null>(null);
  const [targetStatusPreselected, setTargetStatusPreselected] = useState<TaskStatus | undefined>(undefined);
  const [activeDragItem, setActiveDragItem] = useState<BoardTask | null>(null);

  const filteredTasks = tasks.filter((t) => {
    const taskDateStr = new Date(t.scheduled_date).toISOString().split("T")[0];
    if (fromDate && taskDateStr < fromDate) {
      return false;
    }
    if (toDate && taskDateStr > toDate) {
      return false;
    }
    if (selectedProjectId === "NONE" && t.project) {
      return false;
    }
    if (
      selectedProjectId !== "ALL" &&
      selectedProjectId !== "NONE" &&
      t.project?.id !== selectedProjectId
    ) {
      return false;
    }
    if (selectedStatuses.length > 0 && !selectedStatuses.includes(t.status)) {
      return false;
    }
    if (selectedEmployeeId === "UNASSIGNED" && t.assigned_to) {
      return false;
    }
    if (
      selectedEmployeeId !== "ALL" &&
      selectedEmployeeId !== "UNASSIGNED" &&
      t.assigned_to?.id !== selectedEmployeeId
    ) {
      return false;
    }
    return true;
  });

  const visibleColumns =
    selectedStatuses.length > 0
      ? COLUMNS.filter((c) => selectedStatuses.includes(c.key))
      : COLUMNS;

  const exportableTasks = filteredTasks.map((t) => ({
    task_code: t.task_code,
    title: t.title,
    description: t.description,
    status: t.status,
    priority: t.priority,
    scheduled_date: t.scheduled_date,
    is_carried_over: t.is_carried_over,
    carry_over_count: t.carry_over_count,
    assigneeName: t.assigned_to?.full_name ?? null,
  }));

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

  const allowedTargetStatuses: TaskStatus[] | undefined = undefined;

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

  const taskCountsByStatus = tasks.reduce<Record<string, number>>((acc, t) => {
    acc[t.status] = (acc[t.status] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        {/* Left: Compact Date Range Filter (defaults to Today) */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-steel font-medium">Date:</span>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            aria-label="From date"
            className="h-8 px-2 text-xs rounded-buttons border border-ash bg-canvas-white text-charcoal focus:outline-none focus:border-electric-blue"
          />
          <span className="text-fog">to</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            aria-label="To date"
            className="h-8 px-2 text-xs rounded-buttons border border-ash bg-canvas-white text-charcoal focus:outline-none focus:border-electric-blue"
          />
          {(fromDate || toDate) && (
            <button
              type="button"
              onClick={() => {
                setFromDate("");
                setToDate("");
              }}
              className="text-[11px] font-medium text-electric-blue hover:underline cursor-pointer px-1"
            >
              Clear
            </button>
          )}
        </div>

        {/* Right: Filter & Export */}
        <div className="flex items-center gap-2">
          <TaskFilterModal
            columns={COLUMNS}
            taskCountsByStatus={taskCountsByStatus}
            totalTasks={tasks.length}
            selectedStatuses={selectedStatuses}
            onChangeStatuses={setSelectedStatuses}
            selectedEmployeeId={selectedEmployeeId}
            onChangeEmployeeId={setSelectedEmployeeId}
            developers={developers}
            canFilterByEmployee={canReassign}
            projects={projects}
            selectedProjectId={selectedProjectId}
            onChangeProjectId={setSelectedProjectId}
          />
          {userRole === "MANAGER" && (
            <ExportCsvModal tasks={exportableTasks} filenamePrefix="task-board" />
          )}
        </div>
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={collisionDetection}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        <div className="flex gap-4 overflow-x-auto pb-6 min-h-[calc(100vh-210px)] select-none">
          {visibleColumns.map((col) => {
            const colTasks = filteredTasks.filter((t) => t.status === col.key);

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
        userRole={userRole}
        existingAttachmentsCount={activeTaskForModal?._count?.attachments ?? 0}
      />
    </>
  );
}
