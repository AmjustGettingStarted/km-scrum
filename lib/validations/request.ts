import { z } from "zod";

function isValidDateOnly(value: string) {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export const createLeaveSchema = z.object({
  leaveType: z.enum(["SICK", "CASUAL", "ANNUAL", "UNPAID", "OTHER"]),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Start date must be YYYY-MM-DD"),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "End date must be YYYY-MM-DD"),
  startDayPart: z.enum(["FULL", "FIRST_HALF", "SECOND_HALF"]).default("FULL"),
  endDayPart: z.enum(["FULL", "FIRST_HALF", "SECOND_HALF"]).default("FULL"),
  reason: z.string().min(5, "Please provide a reason (min 5 characters)"),
}).superRefine((value, ctx) => {
  if (!isValidDateOnly(value.startDate)) {
    ctx.addIssue({ code: "custom", path: ["startDate"], message: "Enter a valid start date" });
  }
  if (!isValidDateOnly(value.endDate)) {
    ctx.addIssue({ code: "custom", path: ["endDate"], message: "Enter a valid end date" });
  }
  if (value.endDate < value.startDate) {
    ctx.addIssue({ code: "custom", path: ["endDate"], message: "End date must be on or after start date" });
  }
});

export const createComplaintSchema = z.object({
  subject: z.string().min(3, "Subject must be at least 3 characters").max(200),
  description: z.string().min(10, "Please provide detailed description (min 10 characters)"),
});

export const createGeneralTicketSchema = z.object({
  subject: z.string().min(3, "Subject must be at least 3 characters").max(200),
  description: z.string().min(5, "Please describe the issue or question"),
});

export const reviewRequestSchema = z.object({
  requestId: z.string().uuid(),
  status: z.enum(["APPROVED", "REJECTED", "RESOLVED", "CLOSED"]),
  remarks: z.string().min(3, "Reviewer remarks are required (min 3 characters)"),
});

export const projectResourceUrlSchema = z.object({
  projectId: z.string().uuid(),
  resourceId: z.string().uuid().optional(),
  environment: z.enum(["MAIN", "TEST"]),
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(2000).optional().default(""),
  url: z.string(),
  username: z.string().optional().default(""),
  password: z.string().optional().default(""),
  credentialsVisibleToMembers: z.boolean().default(false),
});

export const deleteProjectResourceSchema = z.object({
  resourceId: z.string().uuid(),
  reason: z.string().trim().min(5, "Please provide a deletion reason (minimum 5 characters)").max(1000),
});
