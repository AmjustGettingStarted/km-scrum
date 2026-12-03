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
import { DropdownSelect } from "@/components/ui/dropdown-select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { createProjectAction } from "@/services/project.service";
import { PROJECT_COLOR_PALETTE, pickNextUnusedColor } from "@/lib/project-colors";
import { Plus, AlertCircle, Check, ChevronDown } from "lucide-react";

interface UserOption {
  id: string;
  full_name: string;
  username: string;
  role: string;
}

interface CreateProjectModalProps {
  usedColors: string[];
  projectLeads: UserOption[];
  allUsers: UserOption[];
}

export function CreateProjectModal({
  usedColors,
  projectLeads,
  allUsers,
}: CreateProjectModalProps) {
  const router = useRouter();
  const normalizedUsed = useMemo(
    () => new Set(usedColors.map((c) => c.toUpperCase())),
    [usedColors]
  );

  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState(() => pickNextUnusedColor(usedColors));
  const [leadId, setLeadId] = useState("");
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openModal = () => {
    setColor(pickNextUnusedColor(usedColors));
    setError(null);
    setIsOpen(true);
  };

  const toggleMember = (userId: string) => {
    setMemberIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);
    try {
      const res = await createProjectAction({
        name,
        description,
        color,
        leadId: leadId || null,
        memberIds,
      });
      if (!res.success) {
        setError(res.error ?? "Failed to create project");
        return;
      }
      setName("");
      setDescription("");
      setLeadId("");
      setMemberIds([]);
      setIsOpen(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create project");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <Button type="button" variant="primary" size="sm" onClick={openModal} className="gap-1.5">
        <Plus className="w-3.5 h-3.5" />
        Create Project
      </Button>

      <Dialog open={isOpen} onOpenChange={(open) => !isSubmitting && setIsOpen(open)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Create New Project</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
            {error && (
              <div className="p-2.5 rounded-inputs bg-red-50 border border-red-200 text-red-800 flex items-start gap-2 break-all">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-1">
              <label className="font-medium text-charcoal block">Project Name</label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Project A — Mobile App"
                required
              />
            </div>

            <div className="space-y-1">
              <label className="font-medium text-charcoal block">Description (Optional)</label>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Project scope, goals, or client details..."
                rows={2}
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-medium text-charcoal block" htmlFor="project-color">
                Project Color
              </label>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    id="project-color"
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full justify-between text-xs font-normal"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="w-4 h-4 rounded-full border border-black/10 shrink-0"
                        style={{ backgroundColor: color }}
                      />
                      <span>{PROJECT_COLOR_PALETTE.find((swatch) => swatch.hex === color)?.name ?? "Custom color"}</span>
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  side="bottom"
                  align="start"
                  sideOffset={4}
                  avoidCollisions={false}
                  className="z-[60] w-[var(--radix-dropdown-menu-trigger-width)] max-h-60 overflow-y-auto"
                >
                  {PROJECT_COLOR_PALETTE.map((swatch) => {
                    const isUsed = normalizedUsed.has(swatch.hex.toUpperCase());
                    const isSelected = color.toUpperCase() === swatch.hex.toUpperCase();
                    return (
                      <DropdownMenuItem
                        key={swatch.hex}
                        onSelect={() => setColor(swatch.hex)}
                        className="gap-2 text-xs"
                      >
                        <span
                          aria-hidden="true"
                          className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/10"
                          style={{ backgroundColor: swatch.hex }}
                        />
                        <span className="flex-1">{swatch.name}</span>
                        {isUsed && <span className="text-[10px] text-amber-700">Already in use</span>}
                        {isSelected && <Check className="h-3.5 w-3.5" />}
                      </DropdownMenuItem>
                    );
                  })}
                </DropdownMenuContent>
              </DropdownMenu>
              {normalizedUsed.has(color.toUpperCase()) && (
                <p className="text-[11px] text-amber-700">
                  This color is already in use by another project.
                </p>
              )}
            </div>

            <div className="space-y-1">
              <label className="font-medium text-charcoal block">
                Team Lead / Project Lead
              </label>
              <DropdownSelect
                value={leadId}
                onChange={(e) => setLeadId(e.target.value)}
                className="flex h-9 w-full rounded-inputs border border-ash bg-canvas-white px-3 py-1.5 text-xs text-charcoal focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-midnight-ink"
              >
                <option value="">No Lead Selected</option>
                {projectLeads.map((lead) => (
                  <option key={lead.id} value={lead.id}>
                    {lead.full_name} (@{lead.username}) —{" "}
                    {lead.role === "SCRUM_MASTER" ? "Scrum Master" : "Developer"}
                  </option>
                ))}
              </DropdownSelect>
            </div>

            <div className="space-y-1.5">
              <label className="font-medium text-charcoal block">
                Assign Team Members ({memberIds.length} selected)
              </label>
              <div className="max-h-36 overflow-y-auto border border-ash rounded-cards p-2 space-y-1 bg-paper-mist/30">
                {allUsers.map((u) => {
                  const checked = memberIds.includes(u.id) || leadId === u.id;
                  return (
                    <label
                      key={u.id}
                      className="flex items-center justify-between px-2 py-1 rounded hover:bg-canvas-white cursor-pointer select-none"
                    >
                      <span className="flex items-center gap-2 text-charcoal">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={leadId === u.id}
                          onChange={() => toggleMember(u.id)}
                          className="rounded border-ash"
                        />
                        <span>{u.full_name}</span>
                      </span>
                      <span className="text-[10px] text-fog uppercase">
                        {u.role.replace("_", " ")}
                      </span>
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
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={isSubmitting || name.trim().length < 2}
              >
                {isSubmitting ? "Creating..." : "Create Project"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
