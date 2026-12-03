"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DropdownSelect } from "@/components/ui/dropdown-select";
import { ReviewRequestModal } from "@/components/requests/ReviewRequestModal";
import { formatDate } from "@/lib/utils";
import { calculateLeaveDurationDays, formatLeaveDuration } from "@/lib/leave-duration";
import { Palmtree, ShieldAlert, LifeBuoy } from "lucide-react";

interface RequestsListViewProps {
  requests: any[];
  userRole?: "MANAGER" | "SCRUM_MASTER" | "DEVELOPER";
}

export function RequestsListView({ requests, userRole = "DEVELOPER" }: RequestsListViewProps) {
  const [activeTab, setActiveTab] = useState<"ALL" | "LEAVE" | "COMPLAINT" | "GENERAL">("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "PENDING" | "APPROVED" | "REJECTED">("ALL");
  const [selectedRequestForReview, setSelectedRequestForReview] = useState<any | null>(null);

  const filteredRequests = requests.filter((r) => {
    const matchesCategory = activeTab === "ALL" || r.category === activeTab;
    const matchesStatus = statusFilter === "ALL" || r.status === statusFilter;
    return matchesCategory && matchesStatus;
  });

  const canReview = userRole === "MANAGER" || userRole === "SCRUM_MASTER";
  const currentYear = new Date().getFullYear();
  const currentYearLeaves = requests.filter(
    (request) =>
      request.category === "LEAVE" &&
      request.start_date &&
      new Date(request.start_date).getUTCFullYear() === currentYear
  );

  const getDuration = (request: any) => {
    if (typeof request.duration_days === "number") return request.duration_days;
    if (!request.start_date || !request.end_date) return 0;
    return calculateLeaveDurationDays(
      new Date(request.start_date).toISOString().slice(0, 10),
      new Date(request.end_date).toISOString().slice(0, 10),
      request.start_day_part ?? "FULL",
      request.end_day_part ?? "FULL"
    );
  };

  const getDayPartLabel = (part: string | null | undefined) =>
    part === "FIRST_HALF" ? "First half (morning)" : part === "SECOND_HALF" ? "Second half (afternoon)" : "Full day";

  const leaveTotalsByUser = currentYearLeaves.reduce<Record<string, { name: string; approved: number; pending: number }>>(
    (totals, request) => {
      const userId = request.user_id ?? request.user?.id ?? request.id;
      totals[userId] ??= {
        name: request.user?.full_name ?? "Team member",
        approved: 0,
        pending: 0,
      };
      const duration = getDuration(request);
      if (request.status === "APPROVED") totals[userId].approved += duration;
      if (request.status === "PENDING") totals[userId].pending += duration;
      return totals;
    },
    {}
  );

  return (
    <div className="space-y-4">
      {/* Tab Filter */}
      <div className="flex flex-wrap items-center gap-2 border-b border-ash pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("ALL")}
          className={`px-3 py-1.5 text-xs font-medium rounded-inputs transition-colors cursor-pointer ${
            activeTab === "ALL"
              ? "bg-midnight-ink text-white"
              : "text-steel hover:bg-paper-mist hover:text-charcoal"
          }`}
        >
          All Requests ({requests.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("LEAVE")}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-inputs transition-colors cursor-pointer ${
            activeTab === "LEAVE"
              ? "bg-midnight-ink text-white"
              : "text-steel hover:bg-paper-mist hover:text-charcoal"
          }`}
        >
          <Palmtree className="w-3.5 h-3.5 text-emerald-600" />
          Leaves ({requests.filter((r) => r.category === "LEAVE").length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("COMPLAINT")}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-inputs transition-colors cursor-pointer ${
            activeTab === "COMPLAINT"
              ? "bg-midnight-ink text-white"
              : "text-steel hover:bg-paper-mist hover:text-charcoal"
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5 text-red-600" />
          Complaints ({requests.filter((r) => r.category === "COMPLAINT").length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("GENERAL")}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-inputs transition-colors cursor-pointer ${
            activeTab === "GENERAL"
              ? "bg-midnight-ink text-white"
              : "text-steel hover:bg-paper-mist hover:text-charcoal"
          }`}
        >
          <LifeBuoy className="w-3.5 h-3.5 text-purple-600" />
          Tickets ({requests.filter((r) => r.category === "GENERAL").length})
        </button>
        <div className="ml-auto flex items-center gap-2">
          <span className="text-[11px] text-steel">Status</span>
          <DropdownSelect
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            aria-label="Filter requests by status"
            className="h-8 min-w-32 text-xs"
          >
            <option value="ALL">All</option>
            <option value="PENDING">Pending</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
          </DropdownSelect>
        </div>
      </div>

      {(activeTab === "ALL" || activeTab === "LEAVE") && currentYearLeaves.length > 0 && (
        <div className="rounded-cards border border-ash bg-paper-mist/30 px-4 py-3 text-xs">
          <p className="font-semibold text-charcoal mb-2">Leave totals for {currentYear}</p>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {Object.entries(leaveTotalsByUser).map(([userId, totals]) => (
              <div key={userId} className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-charcoal">{totals.name}:</span>
                <span className="text-emerald-800">Approved {formatLeaveDuration(totals.approved)}</span>
                <span className="text-amber-800">Pending {formatLeaveDuration(totals.pending)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Requests Table */}
      <Card className="p-0 overflow-hidden">
        <table className="w-full text-left text-sm border-collapse">
          <thead>
            <tr className="border-b border-ash bg-paper-mist/60 text-xs font-medium text-steel">
              <th className="py-3 px-4">Code</th>
              <th className="py-3 px-4">Category</th>
              <th className="py-3 px-4">Subject & Details</th>
              <th className="py-3 px-4">Submitted By</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4">Date</th>
              {canReview && <th className="py-3 px-4 text-right">Review</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-ash">
            {filteredRequests.length === 0 ? (
              <tr>
                <td colSpan={canReview ? 7 : 6} className="py-12 text-center text-xs text-fog italic">
                  No requests found in this category.
                </td>
              </tr>
            ) : (
              filteredRequests.map((req) => {
                const statusVariant =
                  req.status === "APPROVED" || req.status === "RESOLVED"
                    ? "success"
                    : req.status === "REJECTED"
                    ? "danger"
                    : "warning";

                return (
                  <tr key={req.id} className="hover:bg-paper-mist/40 transition-colors">
                    <td className="py-3.5 px-4 font-mono text-xs font-semibold text-charcoal">
                      {req.request_code}
                    </td>
                    <td className="py-3.5 px-4">
                      <Badge variant="outline" className="text-[10px]">
                        {req.category}
                      </Badge>
                    </td>
                    <td className="py-3.5 px-4 max-w-sm">
                      <span className="font-medium text-charcoal block">{req.subject}</span>
                      {req.category === "LEAVE" && req.start_date && req.end_date && (
                        <>
                          <p className="text-[11px] font-medium text-emerald-800 mt-0.5">
                            {formatLeaveDuration(getDuration(req))} · {formatDate(req.start_date)}
                            {new Date(req.start_date).getTime() !== new Date(req.end_date).getTime() &&
                              ` – ${formatDate(req.end_date)}`}
                          </p>
                          {(req.start_day_part && req.start_day_part !== "FULL") ||
                          (req.end_day_part && req.end_day_part !== "FULL") ? (
                            <p className="text-[10px] text-steel">
                              {new Date(req.start_date).getTime() === new Date(req.end_date).getTime()
                                ? getDayPartLabel(req.start_day_part)
                                : `Start: ${getDayPartLabel(req.start_day_part)} · End: ${getDayPartLabel(req.end_day_part)}`}
                            </p>
                          ) : null}
                        </>
                      )}
                      <p className="text-xs text-steel line-clamp-2 mt-0.5">{req.description}</p>
                      {req.reviewer_remarks && (
                        <div className="mt-1.5 p-1.5 rounded-inputs bg-paper-mist border border-ash/60 text-[11px] text-graphite">
                          <span className="font-semibold text-charcoal">
                            Review by {req.reviewed_by?.full_name}:
                          </span>{" "}
                          {req.reviewer_remarks}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-medium text-charcoal">
                      {req.user.full_name}
                    </td>
                    <td className="py-3.5 px-4">
                      <Badge variant={statusVariant} className="text-[10px]">
                        {req.status}
                      </Badge>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-steel">{formatDate(req.created_at)}</td>
                    {canReview && (
                      <td className="py-3.5 px-4 text-right">
                        {req.status === "PENDING" ? (
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-xs h-7"
                            onClick={() => setSelectedRequestForReview(req)}
                          >
                            Review
                          </Button>
                        ) : (
                          <span className="text-xs text-fog italic">Closed</span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </Card>

      <ReviewRequestModal
        request={selectedRequestForReview}
        isOpen={Boolean(selectedRequestForReview)}
        onClose={() => setSelectedRequestForReview(null)}
      />
    </div>
  );
}
