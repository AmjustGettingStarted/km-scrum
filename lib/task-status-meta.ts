import type { TaskStatus } from "@prisma/client";

export const TASK_STATUS_META: Record<TaskStatus, { label: string; accentColor: string }> = {
  TO_DO: { label: "To Do", accentColor: "bg-steel" },
  PENDING: { label: "Pending", accentColor: "bg-amber-500" },
  IN_PROGRESS: { label: "In Progress", accentColor: "bg-electric-blue" },
  COMPLETED: { label: "Completed", accentColor: "bg-emerald-600" },
  TESTING: { label: "Testing", accentColor: "bg-purple-600" },
  RELEASED: { label: "Released", accentColor: "bg-indigo-600" },
};
