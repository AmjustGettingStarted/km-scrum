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
import {
  CSV_EXPORT_FIELDS,
  downloadTasksCsv,
  type CsvExportFieldKey,
  type ExportableTaskRow,
} from "@/lib/csv-export";
import { Download } from "lucide-react";

interface ExportCsvModalProps {
  tasks: ExportableTaskRow[];
  filenamePrefix?: string;
}

const MINIMAL_FIELDS: CsvExportFieldKey[] = ["employeeName", "description", "status"];
const ALL_FIELD_KEYS: CsvExportFieldKey[] = CSV_EXPORT_FIELDS.map((f) => f.key);

export function ExportCsvModal({
  tasks,
  filenamePrefix = "tasks-report",
}: ExportCsvModalProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedFields, setSelectedFields] =
    useState<CsvExportFieldKey[]>(ALL_FIELD_KEYS);

  const toggleField = (key: CsvExportFieldKey) => {
    setSelectedFields((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleDownload = () => {
    if (selectedFields.length === 0 || tasks.length === 0) return;
    downloadTasksCsv(tasks, selectedFields, filenamePrefix);
    setIsOpen(false);
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setIsOpen(true)}
        disabled={tasks.length === 0}
        className="gap-1.5"
      >
        <Download className="w-3.5 h-3.5" />
        Export CSV ({tasks.length})
      </Button>

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-charcoal">
              Export Tasks to CSV
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div className="flex items-center justify-between text-steel">
              <span>
                Exporting <strong className="text-charcoal">{tasks.length}</strong>{" "}
                filtered task{tasks.length === 1 ? "" : "s"}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedFields(MINIMAL_FIELDS)}
                  className="text-[11px] text-electric-blue hover:underline cursor-pointer"
                >
                  Name + Description + Status
                </button>
                <span className="text-ash">|</span>
                <button
                  type="button"
                  onClick={() => setSelectedFields(ALL_FIELD_KEYS)}
                  className="text-[11px] text-electric-blue hover:underline cursor-pointer"
                >
                  All
                </button>
              </div>
            </div>

            <div className="space-y-1.5 border border-ash rounded-cards p-3 bg-paper-mist/30">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-steel mb-1.5">
                Select Fields to Include
              </div>
              {CSV_EXPORT_FIELDS.map((field) => {
                const checked = selectedFields.includes(field.key);
                return (
                  <label
                    key={field.key}
                    className="flex items-center gap-2.5 py-1 px-1.5 rounded hover:bg-canvas-white cursor-pointer select-none text-charcoal"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleField(field.key)}
                      className="rounded border-ash"
                    />
                    <span>{field.label}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={handleDownload}
              disabled={selectedFields.length === 0 || tasks.length === 0}
              className="gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Download CSV
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
