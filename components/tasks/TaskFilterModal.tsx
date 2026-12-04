"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { DropdownSelect } from "@/components/ui/dropdown-select";
import { Filter } from "lucide-react";
import type { TaskStatus } from "@prisma/client";

interface TaskFilterModalProps {
  columns: { key: TaskStatus; label: string; accentColor: string }[];
  taskCountsByStatus: Record<string, number>;
  totalTasks: number;
  selectedStatuses: TaskStatus[];
  onChangeStatuses: (statuses: TaskStatus[]) => void;
  selectedEmployeeId: string;
  onChangeEmployeeId: (id: string) => void;
  developers: { id: string; full_name: string }[];
  canFilterByEmployee: boolean;
  projects: { id: string; code: string; name: string; color: string }[];
  selectedProjectId: string;
  onChangeProjectId: (id: string) => void;
}

export function TaskFilterModal({
  columns,
  taskCountsByStatus,
  totalTasks,
  selectedStatuses,
  onChangeStatuses,
  selectedEmployeeId,
  onChangeEmployeeId,
  developers,
  canFilterByEmployee,
  projects,
  selectedProjectId,
  onChangeProjectId,
}: TaskFilterModalProps) {
  const [isOpen, setIsOpen] = useState(false);

  const activeFilterCount =
    selectedStatuses.length +
    (selectedEmployeeId !== "ALL" ? 1 : 0) +
    (selectedProjectId !== "ALL" ? 1 : 0);

  const toggleStatus = (status: TaskStatus) => {
    onChangeStatuses(
      selectedStatuses.includes(status)
        ? selectedStatuses.filter((s) => s !== status)
        : [...selectedStatuses, status]
    );
  };

  const clearAll = () => {
    onChangeStatuses([]);
    onChangeEmployeeId("ALL");
    onChangeProjectId("ALL");
  };

  return (
    <>
      <Button
        type="button"
        variant={activeFilterCount > 0 ? "primary" : "outline"}
        size="sm"
        onClick={() => setIsOpen(true)}
        className="gap-1.5"
      >
        <Filter className="w-3.5 h-3.5" />
        Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
      </Button>

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-charcoal">
              Filter Tasks
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            {/* Status Selection */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-steel block">
                Task Status
              </span>
              <div className="grid grid-cols-2 gap-2">
                {columns.map((col) => {
                  const active = selectedStatuses.includes(col.key);
                  const count = taskCountsByStatus[col.key] ?? 0;
                  return (
                    <button
                      key={col.key}
                      type="button"
                      onClick={() => toggleStatus(col.key)}
                      className={`flex items-center justify-between px-3 py-2 rounded-buttons border text-left font-medium transition-colors cursor-pointer ${
                        active
                          ? "bg-blue-50 text-blue-800 border-blue-300 font-semibold"
                          : "bg-canvas-white text-steel border-ash hover:bg-paper-mist hover:text-charcoal"
                      }`}
                    >
                      <span className="inline-flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full ${col.accentColor}`} />
                        {col.label}
                      </span>
                      <span className="text-[11px] text-fog">{count}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Project Selection */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-steel block">
                Project
              </label>
              <DropdownSelect
                value={selectedProjectId}
                onChange={(e) => onChangeProjectId(e.target.value)}
                aria-label="Filter by project"
                className="w-full h-9 px-2.5 text-xs rounded-inputs border border-ash bg-canvas-white text-charcoal focus:outline-none focus:border-electric-blue cursor-pointer"
              >
                <option value="ALL">All Projects</option>
                <option value="NONE">No Project</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.code})
                  </option>
                ))}
              </DropdownSelect>
            </div>

            {/* Employee Selection */}
            {canFilterByEmployee && (
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-steel block">
                  Employee
                </label>
                <DropdownSelect
                  value={selectedEmployeeId}
                  onChange={(e) => onChangeEmployeeId(e.target.value)}
                  aria-label="Filter by employee"
                  className="w-full h-9 px-2.5 text-xs rounded-inputs border border-ash bg-canvas-white text-charcoal focus:outline-none focus:border-electric-blue cursor-pointer"
                >
                  <option value="ALL">All Employees</option>
                  <option value="UNASSIGNED">Unassigned</option>
                  {developers.map((dev) => (
                    <option key={dev.id} value={dev.id}>
                      {dev.full_name}
                    </option>
                  ))}
                </DropdownSelect>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={clearAll}>
              Clear All
            </Button>
            <Button type="button" variant="primary" size="sm" onClick={() => setIsOpen(false)}>
              Apply
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
