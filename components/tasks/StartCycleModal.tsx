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
import { startCycleAction } from "@/services/cycle.service";
import { getWorkingDaysInRange } from "@/lib/cycle-utils";
import { Play, AlertCircle, CalendarRange } from "lucide-react";

interface StartCycleModalProps {
  openBoardTasksCount: number;
}

function toDateInputValue(d: Date): string {
  return d.toISOString().split("T")[0];
}

function addDays(base: Date, days: number): Date {
  const next = new Date(base);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

export function StartCycleModal({ openBoardTasksCount }: StartCycleModalProps) {
  const router = useRouter();
  const today = useMemo(() => new Date(), []);
  const [isOpen, setIsOpen] = useState(false);
  const [preset, setPreset] = useState<"2W" | "1M" | "CUSTOM">("2W");
  const [name, setName] = useState(() => `Cycle (${toDateInputValue(new Date())})`);
  const [startDate, setStartDate] = useState(() => toDateInputValue(today));
  const [endDate, setEndDate] = useState(() => toDateInputValue(addDays(today, 13)));
  const [includeOpenTasks, setIncludeOpenTasks] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const applyPreset = (nextPreset: "2W" | "1M" | "CUSTOM") => {
    setPreset(nextPreset);
    const base = startDate ? new Date(startDate) : new Date();
    if (nextPreset === "2W") {
      setEndDate(toDateInputValue(addDays(base, 13)));
    } else if (nextPreset === "1M") {
      setEndDate(toDateInputValue(addDays(base, 29)));
    }
  };

  const workingDays = useMemo(() => {
    const s = new Date(startDate);
    const e = new Date(endDate);
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e < s) return 0;
    return getWorkingDaysInRange(s, e);
  }, [startDate, endDate]);

  const handleStart = async () => {
    setIsSubmitting(true);
    setError(null);
    try {
      const res = await startCycleAction({
        name,
        startDate,
        endDate,
        includeOpenTasks,
      });
      if (!res.success) {
        setError(res.error ?? "Failed to start cycle");
        return;
      }
      setIsOpen(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start cycle");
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
        <Play className="w-3.5 h-3.5" />
        Start Cycle
      </Button>

      <Dialog open={isOpen} onOpenChange={(open) => !isSubmitting && setIsOpen(open)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-charcoal">
              Start New Work Cycle
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            {error && (
              <div className="p-2.5 rounded-inputs bg-red-50 border border-red-200 text-red-800 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="font-medium text-charcoal block">Duration Preset</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: "2W" as const, label: "2 Weeks" },
                  { id: "1M" as const, label: "1 Month" },
                  { id: "CUSTOM" as const, label: "Custom" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => applyPreset(opt.id)}
                    className={`px-3 py-1.5 rounded-buttons border text-xs font-medium transition-colors cursor-pointer ${
                      preset === opt.id
                        ? "border-midnight-ink bg-paper-mist text-charcoal font-semibold"
                        : "border-ash bg-canvas-white text-steel hover:bg-paper-mist"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="font-medium text-charcoal block">Cycle Name</label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Dec Sprint 1 (2 Weeks)"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="font-medium text-charcoal block">Start Date</label>
                <Input
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    const nextStart = e.target.value;
                    setStartDate(nextStart);
                    if (preset === "2W" && nextStart) {
                      setEndDate(toDateInputValue(addDays(new Date(nextStart), 13)));
                    } else if (preset === "1M" && nextStart) {
                      setEndDate(toDateInputValue(addDays(new Date(nextStart), 29)));
                    }
                  }}
                />
              </div>
              <div className="space-y-1.5">
                <label className="font-medium text-charcoal block">End Date</label>
                <Input
                  type="date"
                  value={endDate}
                  onChange={(e) => {
                    setPreset("CUSTOM");
                    setEndDate(e.target.value);
                  }}
                />
              </div>
            </div>

            <div className="p-2.5 rounded-inputs bg-paper-mist/70 border border-ash flex items-center justify-between text-steel">
              <span className="inline-flex items-center gap-1.5 font-medium text-charcoal">
                <CalendarRange className="w-3.5 h-3.5 text-indigo-600" />
                Working Days (Mon–Sat, Sun off)
              </span>
              <span className="font-semibold text-charcoal">{workingDays} days</span>
            </div>

            {openBoardTasksCount > 0 && (
              <label className="flex items-center gap-2 text-steel cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeOpenTasks}
                  onChange={(e) => setIncludeOpenTasks(e.target.checked)}
                  className="rounded border-ash"
                />
                <span>
                  Attach {openBoardTasksCount} open task{openBoardTasksCount === 1 ? "" : "s"} on the board to this cycle
                </span>
              </label>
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
              onClick={handleStart}
              disabled={isSubmitting || workingDays === 0 || !name.trim()}
            >
              {isSubmitting ? "Starting..." : "Start Cycle"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
