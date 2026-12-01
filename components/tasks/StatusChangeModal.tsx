"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { transitionTaskStatusAction } from "@/services/status.service";
import { AlertCircle, ArrowRight, Upload, CheckCircle2 } from "lucide-react";
import type { TaskStatus } from "@prisma/client";

const ALL_STATUSES: { key: TaskStatus; label: string }[] = [
  { key: "TO_DO", label: "To Do" },
  { key: "PENDING", label: "Pending" },
  { key: "IN_PROGRESS", label: "In Progress" },
  { key: "COMPLETED", label: "Completed" },
  { key: "TESTING", label: "Testing" },
  { key: "RELEASED", label: "Released" },
];

interface StatusChangeModalProps {
  task: {
    id: string;
    task_code: string;
    title: string;
    status: TaskStatus;
  } | null;
  isOpen: boolean;
  onClose: () => void;
  allowedTargetStatuses?: TaskStatus[];
  userRole?: "MANAGER" | "SCRUM_MASTER" | "DEVELOPER";
  existingAttachmentsCount?: number;
}

export function StatusChangeModal({
  task,
  isOpen,
  onClose,
  allowedTargetStatuses,
  userRole = "DEVELOPER",
  existingAttachmentsCount = 0,
}: StatusChangeModalProps) {
  const router = useRouter();
  const [selectedStatus, setSelectedStatus] = useState<TaskStatus | null>(null);
  const [reason, setReason] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const preselectedKey =
    allowedTargetStatuses && allowedTargetStatuses.length === 1
      ? allowedTargetStatuses[0]
      : null;

  useEffect(() => {
    if (isOpen) {
      setSelectedStatus(preselectedKey);
      setReason("");
      setProofFile(null);
      setError(null);
    }
  }, [isOpen, task?.id, preselectedKey]);

  if (!task) return null;

  const isProofRequired =
    selectedStatus === "COMPLETED" &&
    userRole === "DEVELOPER" &&
    existingAttachmentsCount === 0;
  const hasProofSatisfied =
    !isProofRequired || Boolean(proofFile) || existingAttachmentsCount > 0;

  const availableStatuses = ALL_STATUSES.filter((s) => {
    if (s.key === task.status) return false;
    if (allowedTargetStatuses) return allowedTargetStatuses.includes(s.key);
    return true;
  });

  const handleConfirm = async () => {
    if (!selectedStatus) {
      setError("Please select a target status");
      return;
    }
    if (!reason || reason.trim().length < 5) {
      setError("A mandatory reason of at least 5 characters is required");
      return;
    }
    if (isProofRequired && !proofFile) {
      setError("Please upload a proof file (screenshot, video, log, or build) to mark as Completed");
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      if (proofFile) {
        const formData = new FormData();
        formData.append("taskId", task.id);
        formData.append("file", proofFile);
        const uploadRes = await fetch("/api/files/upload", {
          method: "POST",
          body: formData,
        });
        const uploadData = await uploadRes.json().catch(() => ({}));
        if (!uploadRes.ok || !uploadData.success) {
          throw new Error(uploadData.error || "Failed to upload proof file");
        }
      }

      await transitionTaskStatusAction({
        taskId: task.id,
        newStatus: selectedStatus,
        reason: reason.trim(),
      });
      setReason("");
      setSelectedStatus(null);
      setProofFile(null);
      onClose();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Status transition failed");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2 mb-1">
            <span className="font-mono text-xs font-semibold text-charcoal">{task.task_code}</span>
            <Badge variant="outline" className="text-[10px]">
              Current: {task.status.replace("_", " ")}
            </Badge>
          </div>
          <DialogTitle className="text-base font-medium">Update Task Status</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {error && (
            <div className="p-3 rounded-inputs bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-charcoal block">Target Status</label>
            <div className="grid grid-cols-2 gap-2">
              {availableStatuses.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setSelectedStatus(s.key)}
                  className={`flex items-center justify-between px-3 py-2 rounded-buttons border text-xs font-medium transition-colors cursor-pointer ${
                    selectedStatus === s.key
                      ? "border-midnight-ink bg-paper-mist text-charcoal font-semibold shadow-subtle"
                      : "border-ash bg-canvas-white text-steel hover:bg-paper-mist hover:text-charcoal"
                  }`}
                >
                  <span>{s.label}</span>
                  {selectedStatus === s.key && <ArrowRight className="w-3.5 h-3.5 text-charcoal" />}
                </button>
              ))}
            </div>
          </div>

          {selectedStatus === "COMPLETED" && (
            <div className="space-y-1.5 p-3 rounded-cards border border-ash bg-paper-mist/40">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-charcoal block">
                  Completion Proof {isProofRequired ? "(Required)" : "(Optional)"}
                </label>
                {existingAttachmentsCount > 0 && (
                  <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700 font-medium">
                    <CheckCircle2 className="w-3 h-3" />
                    {existingAttachmentsCount} attachment{existingAttachmentsCount === 1 ? "" : "s"} already uploaded
                  </span>
                )}
              </div>
              <label className="flex items-center gap-2 px-3 py-2 rounded-inputs border border-dashed border-ash bg-canvas-white hover:border-electric-blue cursor-pointer text-xs text-steel">
                <Upload className="w-3.5 h-3.5 text-fog shrink-0" />
                <span className="truncate">
                  {proofFile ? proofFile.name : "Upload screenshot, video, log, or build proof..."}
                </span>
                <input
                  type="file"
                  className="hidden"
                  onChange={(e) => setProofFile(e.target.files?.[0] ?? null)}
                />
              </label>
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-charcoal block">
                Mandatory Explanation / Reason
              </label>
              <span className="text-[10px] text-fog">Min 5 characters</span>
            </div>
            <Textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain why the status is being updated, what was done, or any blockers..."
              rows={3}
              required
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={handleConfirm}
            disabled={isSubmitting || !selectedStatus || reason.trim().length < 5 || !hasProofSatisfied}
          >
            {isSubmitting ? "Saving..." : "Confirm Status Change"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
