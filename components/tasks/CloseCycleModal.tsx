"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { closeCycleAndCarryOverAction } from "@/services/cycle.service";
import { Archive, ArrowRightCircle, AlertCircle, CalendarCheck } from "lucide-react";

interface CloseCycleModalProps {
  cycle: {
    id: string;
    name: string;
    working_days: number;
  };
  counts: {
    total: number;
    completedCount: number;
    carryOverCount: number;
  };
}

export function CloseCycleModal({ cycle, counts }: CloseCycleModalProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCloseCycle = async () => {
    setIsSubmitting(true);
    setError(null);
    try {
      const res = await closeCycleAndCarryOverAction(cycle.id);
      if (!res.success) {
        setError(res.error ?? "Failed to close cycle");
        return;
      }
      setIsOpen(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to close cycle");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setIsOpen(true)}
        className="gap-1.5"
      >
        <CalendarCheck className="w-3.5 h-3.5" />
        Close Month &amp; Carry Over
      </Button>

      <Dialog open={isOpen} onOpenChange={(open) => !isSubmitting && setIsOpen(open)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-charcoal">
              Close {cycle.name} Cycle
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs text-steel">
            <p>
              Closing this 1-month cycle ({cycle.working_days} working days, Mon–Sat) will finalize
              the current board and start the next month cleanly:
            </p>

            {error && (
              <div className="p-2.5 rounded-inputs bg-red-50 border border-red-200 text-red-800 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 rounded-cards border border-emerald-200 bg-emerald-50/60">
                <div className="flex items-center gap-1.5 text-emerald-800 font-semibold mb-1">
                  <Archive className="w-3.5 h-3.5" />
                  <span>Archive Completed</span>
                </div>
                <div className="text-lg font-semibold text-emerald-900">
                  {counts.completedCount}
                </div>
                <p className="text-[11px] text-emerald-700 mt-0.5">
                  Completed &amp; Released tasks cleared from board (preserved in Monthly Calendar).
                </p>
              </div>

              <div className="p-3 rounded-cards border border-amber-200 bg-amber-50/60">
                <div className="flex items-center gap-1.5 text-amber-800 font-semibold mb-1">
                  <ArrowRightCircle className="w-3.5 h-3.5" />
                  <span>Carry Over</span>
                </div>
                <div className="text-lg font-semibold text-amber-900">
                  {counts.carryOverCount}
                </div>
                <p className="text-[11px] text-amber-700 mt-0.5">
                  To Do, Pending, In Progress &amp; Testing tasks moved to next month&apos;s 1st working day.
                </p>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsOpen(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={handleCloseCycle}
              disabled={isSubmitting}
            >
              {isSubmitting ? "Closing Cycle..." : "Confirm Close & Carry Over"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
