"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { closeCycleAndCarryOverAction } from "@/services/cycle.service";
import { getWorkingDaysInRange } from "@/lib/cycle-utils";
import { Archive, ArrowRightCircle, AlertCircle, CalendarCheck } from "lucide-react";

interface CloseCycleModalProps {
  cycle: {
    id: string;
    name: string;
    working_days: number;
    end_date: Date | string;
  };
  counts: {
    total: number;
    completedCount: number;
    carryOverCount: number;
  };
}

function toDateInputValue(d: Date): string {
  return d.toISOString().split("T")[0];
}

function addDays(base: Date, days: number): Date {
  const next = new Date(base);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

export function CloseCycleModal({ cycle, counts }: CloseCycleModalProps) {
  const router = useRouter();
  const defaultNextStart = useMemo(
    () => addDays(new Date(cycle.end_date), 1),
    [cycle.end_date]
  );

  const [isOpen, setIsOpen] = useState(false);
  const [startNextCycle, setStartNextCycle] = useState(false);
  const [nextPreset, setNextPreset] = useState<"2W" | "1M" | "CUSTOM">("2W");
  const [nextName, setNextName] = useState(
    () => `Cycle (${toDateInputValue(defaultNextStart)})`
  );
  const [nextStartDate, setNextStartDate] = useState(() =>
    toDateInputValue(defaultNextStart)
  );
  const [nextEndDate, setNextEndDate] = useState(() =>
    toDateInputValue(addDays(defaultNextStart, 13))
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const applyPreset = (preset: "2W" | "1M" | "CUSTOM") => {
    setNextPreset(preset);
    const base = nextStartDate ? new Date(nextStartDate) : defaultNextStart;
    if (preset === "2W") {
      setNextEndDate(toDateInputValue(addDays(base, 13)));
    } else if (preset === "1M") {
      setNextEndDate(toDateInputValue(addDays(base, 29)));
    }
  };

  const nextWorkingDays = useMemo(() => {
    const s = new Date(nextStartDate);
    const e = new Date(nextEndDate);
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e < s) return 0;
    return getWorkingDaysInRange(s, e);
  }, [nextStartDate, nextEndDate]);

  const handleCloseCycle = async () => {
    setIsSubmitting(true);
    setError(null);
    try {
      const res = await closeCycleAndCarryOverAction({
        cycleId: cycle.id,
        startNextCycle,
        ...(startNextCycle
          ? {
              nextName,
              nextStartDate,
              nextEndDate,
            }
          : {}),
      });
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
        Close Cycle &amp; Carry Over
      </Button>

      <Dialog open={isOpen} onOpenChange={(open) => !isSubmitting && setIsOpen(open)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-charcoal">
              Close {cycle.name}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs text-steel">
            <p>
              Closing this cycle ({cycle.working_days} working days, Mon–Sat) will finalize
              completed work and carry over unfinished tasks:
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
                  Cleared from active board (kept in Monthly Calendar).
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
                  Marked as Carry Over and kept active for the next cycle.
                </p>
              </div>
            </div>

            <label className="flex items-center gap-2 pt-1 text-charcoal font-medium cursor-pointer select-none">
              <input
                type="checkbox"
                checked={startNextCycle}
                onChange={(e) => setStartNextCycle(e.target.checked)}
                className="rounded border-ash"
              />
              <span>Immediately start next cycle</span>
            </label>

            {startNextCycle && (
              <div className="p-3 rounded-cards border border-ash bg-paper-mist/40 space-y-2.5">
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: "2W" as const, label: "2 Weeks" },
                    { id: "1M" as const, label: "1 Month" },
                    { id: "CUSTOM" as const, label: "Custom" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => applyPreset(opt.id)}
                      className={`px-2 py-1 rounded-buttons border text-[11px] font-medium cursor-pointer ${
                        nextPreset === opt.id
                          ? "border-midnight-ink bg-canvas-white text-charcoal font-semibold"
                          : "border-ash bg-canvas-white/60 text-steel"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <Input
                  value={nextName}
                  onChange={(e) => setNextName(e.target.value)}
                  placeholder="Next cycle name"
                />
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    type="date"
                    value={nextStartDate}
                    onChange={(e) => setNextStartDate(e.target.value)}
                  />
                  <Input
                    type="date"
                    value={nextEndDate}
                    onChange={(e) => {
                      setNextPreset("CUSTOM");
                      setNextEndDate(e.target.value);
                    }}
                  />
                </div>
                <div className="text-[11px] text-steel">
                  Working days: <strong className="text-charcoal">{nextWorkingDays}</strong> (Mon–Sat)
                </div>
              </div>
            )}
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
              disabled={
                isSubmitting ||
                (startNextCycle && (!nextName.trim() || nextWorkingDays === 0))
              }
            >
              {isSubmitting ? "Closing Cycle..." : "Confirm Close & Carry Over"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
