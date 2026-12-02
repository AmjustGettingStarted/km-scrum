import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getTaskByIdAction } from "@/services/task.service";
import { getUsersAction } from "@/services/user.service";
import { getWorkspaceMembersForInviteAction } from "@/services/invite.service";
import { getProjectOptionsAction } from "@/services/project.service";
import { getSessionFromCookies } from "@/lib/auth/session";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { TaskHistoryTimeline } from "@/components/tasks/TaskHistoryTimeline";
import { TaskAssigneeSelect } from "@/components/tasks/TaskAssigneeSelect";
import { TaskProjectSelect } from "@/components/tasks/TaskProjectSelect";
import { TaskCollaboratorsSection } from "@/components/tasks/TaskCollaboratorsSection";
import { TaskDetailStatusButton } from "@/components/tasks/TaskDetailStatusButton";
import { AttachmentUploader } from "@/components/files/AttachmentUploader";
import { formatDate } from "@/lib/utils";
import { Calendar, ArrowLeft } from "lucide-react";
import Link from "next/link";

interface TaskDetailPageProps {
  params: Promise<{ id: string }>;
}

async function TaskDetailContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [task, session, users, inviteableMembers, projects] = await Promise.all([
    getTaskByIdAction(id).catch(() => null),
    getSessionFromCookies(),
    getUsersAction().catch(() => []),
    getWorkspaceMembersForInviteAction().catch(() => []),
    getProjectOptionsAction().catch(() => []),
  ]);

  if (!task) {
    notFound();
  }

  const canReassign =
    session?.user.role === "MANAGER" || session?.user.role === "SCRUM_MASTER";
  const canManageCollaborators =
    canReassign ||
    task.assigned_to_id === session?.user.id ||
    task.project?.lead_id === session?.user.id;
  const isDetailedHistory =
    session?.user.role === "MANAGER" || session?.user.role === "SCRUM_MASTER";
  const activeUsers = inviteableMembers.length > 0
    ? inviteableMembers
    : users.filter((u) => u.is_active);
  const developers = users.filter((u) => u.role === "DEVELOPER" && u.is_active);
  const attachmentsCount = task.attachments?.length ?? 0;

  const priorityVariant =
    task.priority === "CRITICAL"
      ? "danger"
      : task.priority === "HIGH"
      ? "warning"
      : task.priority === "MEDIUM"
      ? "blue"
      : "outline";

  return (
    <div className="space-y-6 w-full max-w-7xl pb-12">
      <div>
        <Link
          href="/tasks"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-steel hover:text-charcoal transition-colors mb-3"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to task board
        </Link>

        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="font-mono text-base font-semibold text-charcoal">{task.task_code}</span>
            <Badge variant="outline">{task.status.replace("_", " ")}</Badge>
            <Badge variant={priorityVariant}>{task.priority}</Badge>
            {task.parent_task && (
              <Link
                href={`/tasks/${task.parent_task.id}`}
                className="text-xs font-medium text-electric-blue bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-tags hover:underline"
              >
                From {task.parent_task.task_code}
              </Link>
            )}
          </div>

          <TaskDetailStatusButton
            task={{
              id: task.id,
              task_code: task.task_code,
              title: task.title,
              status: task.status,
            }}
            userRole={session?.user.role}
            existingAttachmentsCount={attachmentsCount}
          />
        </div>

        <h1 className="text-2xl font-medium tracking-tight text-charcoal mt-2">
          {task.title}
        </h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Main Details (Description & Attachments) */}
        <div className="lg:col-span-8 space-y-6">
          <Card>
            <CardHeader className="pb-3 border-b border-ash/60">
              <CardTitle className="text-sm font-semibold uppercase tracking-wider text-steel">
                Description &amp; Specifications
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4 text-sm text-charcoal leading-relaxed whitespace-pre-wrap">
              {task.description}
            </CardContent>
          </Card>

          {/* Task Attachments & Proofs */}
          <Card>
            <CardHeader className="pb-3 border-b border-ash/60">
              <CardTitle className="text-sm font-semibold uppercase tracking-wider text-steel">
                Task Attachments &amp; Builds ({attachmentsCount})
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <AttachmentUploader
                taskId={task.id}
                initialAttachments={task.attachments?.map((a: any) => ({
                  ...a,
                  file_size: Number(a.file_size),
                }))}
              />
            </CardContent>
          </Card>
        </div>

        {/* Sidebar Metadata & Quick Controls */}
        <div className="lg:col-span-4 space-y-4">
          <Card className="space-y-4 text-xs">
            <div>
              <span className="text-fog font-medium block mb-1.5">Current Status</span>
              <div className="flex items-center justify-between gap-2 mb-2">
                <Badge variant="outline" className="text-xs">
                  {task.status.replace("_", " ")}
                </Badge>
              </div>
              <TaskDetailStatusButton
                task={{
                  id: task.id,
                  task_code: task.task_code,
                  title: task.title,
                  status: task.status,
                }}
                userRole={session?.user.role}
                existingAttachmentsCount={attachmentsCount}
                variant="outline"
                fullWidth
              />
            </div>

            <div className="border-t border-ash/60 pt-3">
              <span className="text-fog font-medium block mb-1">Project</span>
              <TaskProjectSelect
                taskId={task.id}
                currentProject={task.project ?? null}
                projects={projects}
                canChange={canReassign}
              />
            </div>

            <div className="border-t border-ash/60 pt-3">
              <span className="text-fog font-medium block mb-1">Assigned Developer</span>
              <TaskAssigneeSelect
                taskId={task.id}
                currentAssigneeId={task.assigned_to?.id ?? null}
                currentAssigneeName={task.assigned_to?.full_name ?? null}
                developers={developers}
                canReassign={canReassign}
              />
            </div>

            <div className="border-t border-ash/60 pt-3">
              <TaskCollaboratorsSection
                taskId={task.id}
                primaryAssigneeId={task.assigned_to?.id ?? null}
                collaborators={task.collaborators ?? []}
                projectMemberIds={task.project?.members?.map((m) => m.user_id) ?? []}
                allUsers={activeUsers}
                canManageInvites={canManageCollaborators}
                currentUserId={session?.user.id}
              />
            </div>

            <div className="border-t border-ash/60 pt-3">
              <span className="text-fog font-medium block mb-1">Scheduled Date</span>
              <div className="flex items-center gap-1.5 text-charcoal font-medium">
                <Calendar className="w-3.5 h-3.5 text-steel" />
                <span>{formatDate(task.scheduled_date)}</span>
              </div>
            </div>

            {task.due_date && (
              <div className="border-t border-ash/60 pt-3">
                <span className="text-fog font-medium block mb-1">Due Date</span>
                <div className="flex items-center gap-1.5 text-charcoal font-medium">
                  <Calendar className="w-3.5 h-3.5 text-amber-600" />
                  <span>{formatDate(task.due_date)}</span>
                </div>
              </div>
            )}

            <div className="border-t border-ash/60 pt-3">
              <span className="text-fog font-medium block mb-1">Created By</span>
              <span className="text-steel font-medium">
                {task.created_by.full_name} ({formatDate(task.created_at)})
              </span>
            </div>
          </Card>
        </div>
      </div>

      {/* History & Audit Trail at the very bottom (Full Width) */}
      <Card>
        <CardHeader className="pb-3 border-b border-ash/60">
          <CardTitle className="text-sm font-semibold uppercase tracking-wider text-steel">
            {isDetailedHistory
              ? `Detailed Status & Activity History (${task.status_history.length} transitions • ${task.activity_logs.length} events)`
              : `Status History & Explanations (${task.status_history.length})`}
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-4">
          <TaskHistoryTimeline
            history={task.status_history}
            activityLogs={task.activity_logs}
            taskCreatedAt={task.created_at}
            currentStatus={task.status}
            isDetailed={isDetailedHistory}
          />
        </CardContent>
      </Card>
    </div>
  );
}

function TaskDetailSkeleton() {
  return (
    <div className="space-y-6 max-w-4xl animate-pulse">
      <div className="h-6 w-32 bg-paper-mist rounded-inputs"></div>
      <div className="h-8 w-80 bg-paper-mist rounded-inputs"></div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-2 h-64 bg-paper-mist rounded-cards"></div>
        <div className="h-64 bg-paper-mist rounded-cards"></div>
      </div>
    </div>
  );
}

export default function TaskDetailPage({ params }: TaskDetailPageProps) {
  return (
    <Suspense fallback={<TaskDetailSkeleton />}>
      <TaskDetailContent params={params} />
    </Suspense>
  );
}
