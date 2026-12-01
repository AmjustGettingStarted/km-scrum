import { Suspense } from "react";
import { connection } from "next/server";
import { getTasksAction } from "@/services/task.service";
import { getUsersAction } from "@/services/user.service";
import { getActiveCycleSummaryAction } from "@/services/cycle.service";
import { getProjectOptionsAction } from "@/services/project.service";
import { getSessionFromCookies } from "@/lib/auth/session";
import { TaskBoardView } from "@/components/tasks/TaskBoardView";
import { CreateTaskModal } from "@/components/tasks/CreateTaskModal";
import { CloseCycleModal } from "@/components/tasks/CloseCycleModal";
import { StartCycleModal } from "@/components/tasks/StartCycleModal";
import { formatShortDateUTC } from "@/lib/cycle-utils";
import { KanbanSquare, CalendarRange } from "lucide-react";

async function TaskBoardContent({
  searchParamsPromise,
}: {
  searchParamsPromise?: Promise<{ project?: string }>;
}) {
  await connection();
  const [resolvedParams, tasks, users, session, cycleSummary, projects] =
    await Promise.all([
      searchParamsPromise ? searchParamsPromise.catch(() => ({})) : Promise.resolve({}),
      getTasksAction().catch(() => []),
      getUsersAction().catch(() => []),
      getSessionFromCookies(),
      getActiveCycleSummaryAction().catch(() => null),
      getProjectOptionsAction().catch(() => []),
    ]);
  const initialProjectId = (resolvedParams as { project?: string } | undefined)?.project;

  const developers = users.filter((u) => u.role === "DEVELOPER" && u.is_active);
  const canManageCycle =
    session?.user.role === "MANAGER" || session?.user.role === "SCRUM_MASTER";

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <div className="inline-flex items-center gap-1.5 text-xs text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded-tags font-medium">
              <KanbanSquare className="w-3.5 h-3.5" />
              6-Status Task Board
            </div>
            {cycleSummary?.cycle ? (
              <div className="inline-flex items-center gap-1.5 text-xs text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 rounded-tags font-medium">
                <CalendarRange className="w-3.5 h-3.5" />
                Cycle: {cycleSummary.cycle.name} ({formatShortDateUTC(cycleSummary.cycle.start_date)} &ndash;{" "}
                {formatShortDateUTC(cycleSummary.cycle.end_date)} &bull; {cycleSummary.cycle.working_days} Working Days)
              </div>
            ) : (
              <div className="inline-flex items-center gap-1.5 text-xs text-steel bg-paper-mist border border-ash px-2.5 py-0.5 rounded-tags font-medium">
                <CalendarRange className="w-3.5 h-3.5" />
                No Active Cycle
              </div>
            )}
          </div>
          <h1 className="text-2xl font-medium tracking-tight text-charcoal">Workspace Tasks</h1>
          <p className="text-sm text-steel mt-0.5">
            {session?.user.role === "DEVELOPER"
              ? "Viewing tasks assigned to you. Every status change requires a mandatory explanation."
              : "Track all team tasks, manage status transitions, and unblock developers."}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {canManageCycle && cycleSummary?.cycle && (
            <CloseCycleModal
              cycle={cycleSummary.cycle}
              counts={cycleSummary.counts}
            />
          )}
          {canManageCycle && !cycleSummary?.cycle && (
            <StartCycleModal openBoardTasksCount={cycleSummary?.openBoardTasksCount ?? 0} />
          )}
          <CreateTaskModal
            developers={developers}
            projects={projects}
            userRole={session?.user.role}
            currentUserId={session?.user.id}
          />
        </div>
      </div>

      <TaskBoardView
        tasks={tasks}
        userRole={session?.user.role}
        developers={developers}
        projects={projects}
        initialProjectId={initialProjectId}
      />
    </>
  );
}

function BoardSkeleton() {
  return (
    <div className="flex gap-4 overflow-x-auto pb-6 min-h-[calc(100vh-210px)]">
      {[1, 2, 3, 4, 5, 6].map((i) => (
        <div key={i} className="w-72 shrink-0 h-96 rounded-cards bg-paper-mist/40 border border-ash p-3 animate-pulse"></div>
      ))}
    </div>
  );
}

export default function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{ project?: string }>;
}) {
  return (
    <div className="space-y-4">
      <Suspense fallback={<BoardSkeleton />}>
        <TaskBoardContent searchParamsPromise={searchParams} />
      </Suspense>
    </div>
  );
}
