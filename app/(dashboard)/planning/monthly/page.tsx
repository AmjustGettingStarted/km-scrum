import { Suspense } from "react";
import { connection } from "next/server";
import { getMonthlyPlanningDataAction } from "@/services/planning.service";
import { isSunday, formatShortDateUTC } from "@/lib/cycle-utils";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CalendarDays, ArrowRightCircle, CheckCircle2, Clock } from "lucide-react";
import Link from "next/link";

const WEEK_DAYS = [
  { label: "Mon", isOff: false },
  { label: "Tue", isOff: false },
  { label: "Wed", isOff: false },
  { label: "Thu", isOff: false },
  { label: "Fri", isOff: false },
  { label: "Sat", isOff: false },
  { label: "Sun (Off)", isOff: true },
];

interface MonthlyPlanningPageProps {
  searchParams: Promise<{ year?: string; month?: string }>;
}

async function MonthlyCalendarContent({
  paramsPromise,
}: {
  paramsPromise: Promise<{ year?: string; month?: string }>;
}) {
  await connection();
  const { year: qYear, month: qMonth } = await paramsPromise;
  const now = new Date();
  const year = qYear ? parseInt(qYear, 10) : now.getFullYear();
  const month = qMonth ? parseInt(qMonth, 10) : now.getMonth() + 1;

  const data = await getMonthlyPlanningDataAction(year, month);

  const monthName = new Date(year, month - 1, 1).toLocaleString("en-US", {
    month: "long",
  });

  const leadingBlanks = Array.from({ length: data.firstDayOffset }, (_, i) => i);
  const daysArray = Array.from({ length: data.daysInMonth }, (_, i) => i + 1);

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <div className="inline-flex items-center gap-1.5 text-xs text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 rounded-tags font-medium">
              <CalendarDays className="w-3.5 h-3.5" />
              Monthly Schedule &amp; Cycle History
            </div>
            {data.cycles.map((c) => (
              <Badge
                key={c.id}
                variant={c.status === "CLOSED" ? "outline" : "blue"}
                className="text-[11px]"
                title={`${formatShortDateUTC(c.start_date)} – ${formatShortDateUTC(c.end_date)} (${c.working_days} working days)`}
              >
                {c.name} &bull; {c.status === "CLOSED" ? "Closed" : "Active"}
              </Badge>
            ))}
          </div>
          <h1 className="text-2xl font-medium tracking-tight text-charcoal">
            {monthName} {year}
          </h1>
          <p className="text-sm text-steel mt-0.5">
            {data.workingDays} working days (6 days/week, Sun off) &bull; {data.totalTasks} scheduled tasks
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href={`/planning/monthly?year=${month === 1 ? year - 1 : year}&month=${
              month === 1 ? 12 : month - 1
            }`}
            className="px-3 py-1.5 text-xs font-medium border border-ash rounded-buttons hover:bg-paper-mist text-charcoal transition-colors"
          >
            &larr; Prev Month
          </Link>
          <Link
            href={`/planning/monthly?year=${month === 12 ? year + 1 : year}&month=${
              month === 12 ? 1 : month + 1
            }`}
            className="px-3 py-1.5 text-xs font-medium border border-ash rounded-buttons hover:bg-paper-mist text-charcoal transition-colors"
          >
            Next Month &rarr;
          </Link>
        </div>
      </div>

      {/* Cycle Summary Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Card className="p-3.5">
          <div className="text-[11px] font-medium text-steel">Working Days</div>
          <div className="text-xl font-semibold text-charcoal mt-0.5">{data.workingDays}</div>
          <div className="text-[10px] text-fog mt-0.5">Mon–Sat (Sun off)</div>
        </Card>
        <Card className="p-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-700">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Completed</span>
          </div>
          <div className="text-xl font-semibold text-charcoal mt-0.5">
            {data.summary.completedTasks}
          </div>
          <div className="text-[10px] text-fog mt-0.5">Completed &amp; Released</div>
        </Card>
        <Card className="p-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-amber-700">
            <Clock className="w-3.5 h-3.5" />
            <span>Pending / Open</span>
          </div>
          <div className="text-xl font-semibold text-charcoal mt-0.5">
            {data.summary.pendingTasks}
          </div>
          <div className="text-[10px] text-fog mt-0.5">To Do, Pending, In Progress, Testing</div>
        </Card>
        <Card className="p-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-indigo-700">
            <ArrowRightCircle className="w-3.5 h-3.5" />
            <span>Carry Over</span>
          </div>
          <div className="text-xl font-semibold text-charcoal mt-0.5">
            {data.summary.carriedOverInTasks + data.summary.carriedOverOutTasks}
          </div>
          <div className="text-[10px] text-fog mt-0.5">
            {data.summary.carriedOverInTasks} in &bull; {data.summary.carriedOverOutTasks} out
          </div>
        </Card>
      </div>

      <Card className="p-0 overflow-hidden">
        <div className="grid grid-cols-7 bg-paper-mist/60 border-b border-ash">
          {WEEK_DAYS.map((wd) => (
            <div
              key={wd.label}
              className={`px-2.5 py-2 text-[11px] font-semibold uppercase tracking-wider text-center ${
                wd.isOff ? "text-fog bg-paper-mist" : "text-steel"
              }`}
            >
              {wd.label}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-px bg-ash p-px">
          {leadingBlanks.map((blank) => (
            <div key={`blank-${blank}`} className="bg-paper-mist/30 min-h-[100px]" />
          ))}

          {daysArray.map((day) => {
            const breakdown = data.dayBreakdown[day];
            const dateStr = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
            const sunday = isSunday(year, month, day);

            return (
              <div
                key={day}
                className={`min-h-[100px] p-2.5 flex flex-col justify-between transition-colors ${
                  sunday
                    ? "bg-paper-mist/70 text-fog"
                    : "bg-canvas-white hover:bg-paper-mist/40"
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className={`text-xs font-semibold ${sunday ? "text-fog" : "text-charcoal"}`}>
                    {day}
                  </span>
                  {sunday ? (
                    <span className="text-[10px] italic text-fog">Off</span>
                  ) : breakdown && breakdown.total > 0 ? (
                    <Badge variant="blue" className="text-[10px] px-1.5 py-0">
                      {breakdown.total}
                    </Badge>
                  ) : null}
                </div>

                {breakdown && breakdown.total > 0 && (
                  <div className="flex flex-wrap gap-1 my-1.5">
                    {breakdown.pending > 0 && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                        {breakdown.pending} pending
                      </span>
                    )}
                    {breakdown.carriedOver > 0 && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                        {breakdown.carriedOver} carry-over
                      </span>
                    )}
                    {breakdown.completed > 0 && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {breakdown.completed} done
                      </span>
                    )}
                  </div>
                )}

                <div className="mt-auto text-right">
                  <Link
                    href={`/planning/daily?date=${dateStr}`}
                    className="text-[10px] text-electric-blue hover:underline"
                  >
                    View day &rarr;
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {data.carriedOverOutList.length > 0 && (
        <Card className="p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <ArrowRightCircle className="w-4 h-4 text-amber-600" />
              <h2 className="text-sm font-semibold text-charcoal">
                Carried Over to Next Cycle ({data.carriedOverOutList.length})
              </h2>
            </div>
            <span className="text-xs text-fog">
              Tasks from {monthName} {year} moved forward when the cycle closed
            </span>
          </div>
          <div className="divide-y divide-ash/60">
            {data.carriedOverOutList.map((task) => (
              <div key={task.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <Link
                    href={`/tasks/${task.id}`}
                    className="font-mono font-semibold text-electric-blue hover:underline shrink-0"
                  >
                    {task.task_code}
                  </Link>
                  <span className="text-charcoal truncate">{task.title}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {task.assigneeName && (
                    <span className="text-steel">{task.assigneeName}</span>
                  )}
                  <Badge variant="warning" className="text-[10px]">
                    {task.status.replace("_", " ")}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

export default function MonthlyPlanningPage({ searchParams }: MonthlyPlanningPageProps) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse bg-paper-mist rounded-cards" />}>
      <MonthlyCalendarContent paramsPromise={searchParams} />
    </Suspense>
  );
}
