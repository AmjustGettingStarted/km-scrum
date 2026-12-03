"use client";

import { useState } from "react";
import { DropdownSelect } from "@/components/ui/dropdown-select";
import { useRouter } from "next/navigation";
import { updateTaskAction } from "@/services/task.service";
import { UserPlus } from "lucide-react";

interface DeveloperOption {
  id: string;
  full_name: string;
}

interface TaskAssigneeSelectProps {
  taskId: string;
  currentAssigneeId: string | null;
  currentAssigneeName: string | null;
  developers: DeveloperOption[];
  canReassign: boolean;
  compact?: boolean;
}

export function TaskAssigneeSelect({
  taskId,
  currentAssigneeId,
  currentAssigneeName,
  developers,
  canReassign,
  compact = false,
}: TaskAssigneeSelectProps) {
  const router = useRouter();
  const [assigneeId, setAssigneeId] = useState(currentAssigneeId ?? "");
  const [isSaving, setIsSaving] = useState(false);

  if (!canReassign) {
    return currentAssigneeName ? (
      <div className="flex items-center gap-1.5" title={`Assigned to ${currentAssigneeName}`}>
        <div className="w-5 h-5 rounded-full bg-paper-mist border border-ash flex items-center justify-center text-[10px] font-semibold text-charcoal">
          {currentAssigneeName.charAt(0).toUpperCase()}
        </div>
        <span className="text-[11px] max-w-[80px] truncate">{currentAssigneeName}</span>
      </div>
    ) : (
      <span className="text-[11px] text-fog italic">Unassigned</span>
    );
  }

  const handleChange = async (nextId: string) => {
    setAssigneeId(nextId);
    setIsSaving(true);
    try {
      await updateTaskAction(taskId, {
        assignedToId: nextId || null,
      });
      router.refresh();
    } catch (err) {
      console.error("Failed to reassign task:", err);
      setAssigneeId(currentAssigneeId ?? "");
    } finally {
      setIsSaving(false);
    }
  };

  if (compact) {
    return (
      <div
        className="flex items-center gap-1"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        <UserPlus className="w-3 h-3 text-fog shrink-0" />
        <DropdownSelect
          value={assigneeId}
          disabled={isSaving}
          onChange={(e) => handleChange(e.target.value)}
          aria-label="Assign developer"
          className="text-[11px] bg-transparent border border-transparent hover:border-ash focus:border-electric-blue rounded px-1 py-0.5 text-charcoal max-w-[110px] truncate cursor-pointer focus:outline-none disabled:opacity-50"
        >
          <option value="">Unassigned</option>
          {developers.map((dev) => (
            <option key={dev.id} value={dev.id}>
              {dev.full_name}
            </option>
          ))}
        </DropdownSelect>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <DropdownSelect
        value={assigneeId}
        disabled={isSaving}
        onChange={(e) => handleChange(e.target.value)}
        aria-label="Assign developer"
        className="w-full h-8 px-2.5 text-xs rounded-inputs border border-ash bg-canvas-white text-charcoal focus:outline-none focus:border-electric-blue disabled:opacity-50 cursor-pointer"
      >
        <option value="">Unassigned</option>
        {developers.map((dev) => (
          <option key={dev.id} value={dev.id}>
            {dev.full_name}
          </option>
        ))}
      </DropdownSelect>
      {isSaving && <span className="text-[10px] text-fog block">Saving...</span>}
    </div>
  );
}
