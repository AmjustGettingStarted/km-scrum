"use client";

import { useState } from "react";
import { DropdownSelect } from "@/components/ui/dropdown-select";
import { useRouter } from "next/navigation";
import { updateTaskAction } from "@/services/task.service";

interface ProjectOption {
  id: string;
  code: string;
  name: string;
  color: string;
}

interface TaskProjectSelectProps {
  taskId: string;
  currentProject: ProjectOption | null;
  projects: ProjectOption[];
  canChange: boolean;
}

export function TaskProjectSelect({
  taskId,
  currentProject,
  projects,
  canChange,
}: TaskProjectSelectProps) {
  const router = useRouter();
  const [projectId, setProjectId] = useState(currentProject?.id ?? "");
  const [isSaving, setIsSaving] = useState(false);

  if (!canChange) {
    return currentProject ? (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-charcoal">
        <span
          className="w-2.5 h-2.5 rounded-full shrink-0"
          style={{ backgroundColor: currentProject.color }}
        />
        {currentProject.name} ({currentProject.code})
      </span>
    ) : (
      <span className="text-xs text-fog italic">No Project</span>
    );
  }

  const handleChange = async (nextId: string) => {
    setProjectId(nextId);
    setIsSaving(true);
    try {
      await updateTaskAction(taskId, {
        projectId: nextId || null,
      });
      router.refresh();
    } catch (err) {
      console.error("Failed to change project:", err);
      setProjectId(currentProject?.id ?? "");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-1">
      <DropdownSelect
        value={projectId}
        disabled={isSaving}
        onChange={(e) => handleChange(e.target.value)}
        aria-label="Task project"
        className="w-full h-8 px-2.5 text-xs rounded-inputs border border-ash bg-canvas-white text-charcoal focus:outline-none focus:border-electric-blue disabled:opacity-50 cursor-pointer"
      >
        <option value="">No Project</option>
        {projects.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name} ({p.code})
          </option>
        ))}
      </DropdownSelect>
      {isSaving && <span className="text-[10px] text-fog block">Saving...</span>}
    </div>
  );
}
