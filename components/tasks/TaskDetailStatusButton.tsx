"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { StatusChangeModal } from "@/components/tasks/StatusChangeModal";
import { ArrowRightLeft } from "lucide-react";
import type { TaskStatus, UserRole } from "@prisma/client";

interface TaskDetailStatusButtonProps {
  task: {
    id: string;
    task_code: string;
    title: string;
    status: TaskStatus;
  };
  userRole?: UserRole;
  existingAttachmentsCount: number;
  variant?: "primary" | "outline";
  fullWidth?: boolean;
}

export function TaskDetailStatusButton({
  task,
  userRole = "DEVELOPER",
  existingAttachmentsCount,
  variant = "primary",
  fullWidth = false,
}: TaskDetailStatusButtonProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        variant={variant}
        size="sm"
        onClick={() => setIsOpen(true)}
        className={`gap-1.5 ${fullWidth ? "w-full justify-center" : ""}`}
      >
        <ArrowRightLeft className="w-3.5 h-3.5" />
        Update Status
      </Button>

      <StatusChangeModal
        task={task}
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        userRole={userRole}
        existingAttachmentsCount={existingAttachmentsCount}
      />
    </>
  );
}
