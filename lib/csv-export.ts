export type CsvExportFieldKey =
  | "employeeName"
  | "taskCode"
  | "title"
  | "description"
  | "status"
  | "priority"
  | "scheduledDate"
  | "carryOver";

export interface CsvExportFieldDef {
  key: CsvExportFieldKey;
  label: string;
}

export const CSV_EXPORT_FIELDS: CsvExportFieldDef[] = [
  { key: "employeeName", label: "Employee Name" },
  { key: "taskCode", label: "Task Code" },
  { key: "title", label: "Task Title" },
  { key: "description", label: "Task Description" },
  { key: "status", label: "Status" },
  { key: "priority", label: "Priority" },
  { key: "scheduledDate", label: "Scheduled Date" },
  { key: "carryOver", label: "Carry Over" },
];

export interface ExportableTaskRow {
  task_code: string;
  title: string;
  description?: string | null;
  status: string;
  priority: string;
  scheduled_date?: Date | string | null;
  is_carried_over?: boolean;
  carry_over_count?: number;
  assigneeName?: string | null;
}

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function formatStatusLabel(status: string): string {
  return status
    .split("_")
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(" ");
}

function formatScheduledDate(value?: Date | string | null): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().split("T")[0];
}

export function downloadTasksCsv(
  tasks: ExportableTaskRow[],
  selectedFields: CsvExportFieldKey[],
  filenamePrefix = "tasks-report"
) {
  const activeDefs = CSV_EXPORT_FIELDS.filter((f) =>
    selectedFields.includes(f.key)
  );
  if (activeDefs.length === 0) return;

  const sorted = [...tasks].sort((a, b) => {
    const empA = a.assigneeName?.trim() || "zzz_Unassigned";
    const empB = b.assigneeName?.trim() || "zzz_Unassigned";
    const empCmp = empA.localeCompare(empB);
    if (empCmp !== 0) return empCmp;
    const statusCmp = a.status.localeCompare(b.status);
    if (statusCmp !== 0) return statusCmp;
    return a.task_code.localeCompare(b.task_code);
  });

  const headerRow = activeDefs.map((f) => escapeCsvCell(f.label)).join(",");

  const dataRows = sorted.map((t) =>
    activeDefs
      .map((f) => {
        switch (f.key) {
          case "employeeName":
            return escapeCsvCell(t.assigneeName?.trim() || "Unassigned");
          case "taskCode":
            return escapeCsvCell(t.task_code);
          case "title":
            return escapeCsvCell(t.title);
          case "description":
            return escapeCsvCell(t.description ?? "");
          case "status":
            return escapeCsvCell(formatStatusLabel(t.status));
          case "priority":
            return escapeCsvCell(t.priority);
          case "scheduledDate":
            return escapeCsvCell(formatScheduledDate(t.scheduled_date));
          case "carryOver":
            return escapeCsvCell(
              t.is_carried_over
                ? `Yes${t.carry_over_count && t.carry_over_count > 1 ? ` (${t.carry_over_count}x)` : ""}`
                : "No"
            );
        }
      })
      .join(",")
  );

  const csvContent = "\uFEFF" + [headerRow, ...dataRows].join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const dateStamp = new Date().toISOString().split("T")[0];
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", `${filenamePrefix}-${dateStamp}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
