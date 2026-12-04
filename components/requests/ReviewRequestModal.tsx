"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { reviewRequestAction } from "@/services/request.service";
import { calculateLeaveDurationDays, formatLeaveDuration } from "@/lib/leave-duration";
import { formatDate } from "@/lib/utils";
import type { RequestStatus } from "@prisma/client";

interface ReviewRequestModalProps {
  request: {
    id: string;
    request_code: string;
    subject: string;
    category: string;
    user: { full_name: string };
    leave_type?: string | null;
    start_date?: Date | string | null;
    end_date?: Date | string | null;
    start_day_part?: "FULL" | "FIRST_HALF" | "SECOND_HALF" | null;
    end_day_part?: "FULL" | "FIRST_HALF" | "SECOND_HALF" | null;
    duration_days?: number | null;
  } | null;
  isOpen: boolean;
  onClose: () => void;
}

export function ReviewRequestModal({ request, isOpen, onClose }: ReviewRequestModalProps) {
  const [remarks, setRemarks] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!request) return null;

  const handleReview = async (newStatus: RequestStatus) => {
    if (!remarks.trim() || remarks.trim().length < 3) {
      setError("Reviewer remarks are required (minimum 3 characters)");
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      await reviewRequestAction(request.id, newStatus, remarks.trim());
      setRemarks("");
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Review action failed");
    } finally {
      setIsSubmitting(false);
    }
  };

  const isLeave = request.category === "LEAVE";
  const leaveDuration = request.duration_days ?? (
    request.start_date && request.end_date
      ? calculateLeaveDurationDays(
          new Date(request.start_date).toISOString().slice(0, 10),
          new Date(request.end_date).toISOString().slice(0, 10),
          request.start_day_part ?? "FULL",
          request.end_day_part ?? "FULL"
        )
      : null
  );

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Review {request.request_code}</DialogTitle>
        </DialogHeader>

        <div className="space-y-3 py-2 text-left">
          <p className="text-xs text-steel">
            Submitted by <strong>{request.user.full_name}</strong>: &quot;{request.subject}&quot;
          </p>

          {isLeave && request.start_date && request.end_date && (
            <div className="rounded-inputs border border-ash bg-paper-mist/40 p-2.5 text-xs text-charcoal">
              <p>
                <strong>Duration:</strong> {leaveDuration === null ? "—" : formatLeaveDuration(leaveDuration)}
              </p>
              <p className="mt-1 text-steel">
                {formatDate(request.start_date)} – {formatDate(request.end_date)}
              </p>
              <p className="mt-1 text-steel">
                Start: {request.start_day_part === "FIRST_HALF" ? "First half" : request.start_day_part === "SECOND_HALF" ? "Second half" : "Full day"}
                {new Date(request.start_date).getTime() !== new Date(request.end_date).getTime() &&
                  ` · End: ${request.end_day_part === "FIRST_HALF" ? "First half" : request.end_day_part === "SECOND_HALF" ? "Second half" : "Full day"}`}
              </p>
            </div>
          )}

          {error && <p className="text-xs text-red-600 font-medium">{error}</p>}

          <div className="space-y-1">
            <label className="text-xs font-medium text-charcoal">Reviewer Remarks / Feedback</label>
            <Textarea
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="State approval conditions, resolution notes, or rejection reasoning..."
              rows={3}
              required
            />
          </div>
        </div>

        <DialogFooter className="flex justify-between sm:justify-between">
          <Button variant="outline" size="sm" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>

          <div className="flex gap-2">
            {isLeave ? (
              <>
                <Button
                  variant="destructive"
                  size="sm"
                  disabled={isSubmitting}
                  onClick={() => handleReview("REJECTED")}
                >
                  Reject
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={isSubmitting}
                  onClick={() => handleReview("APPROVED")}
                >
                  Approve Leave
                </Button>
              </>
            ) : (
              <Button
                variant="primary"
                size="sm"
                disabled={isSubmitting}
                onClick={() => handleReview("RESOLVED")}
              >
                Mark Resolved
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
