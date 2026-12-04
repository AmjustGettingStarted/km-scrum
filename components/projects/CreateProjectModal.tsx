"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Check, ChevronDown, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { createProjectAction } from "@/services/project.service";
import { pickNextUnusedColor, PROJECT_COLOR_PALETTE } from "@/lib/project-colors";

export function CreateProjectModal({ usedColors }: { usedColors: string[] }) {
  const router = useRouter();
  const normalizedUsed = useMemo(() => new Set(usedColors.map((color) => color.toUpperCase())), [usedColors]);
  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState(() => pickNextUnusedColor(usedColors));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openModal = () => {
    setColor(pickNextUnusedColor(usedColors));
    setError(null);
    setIsOpen(true);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSubmitting(true);
    setError(null);
    try {
      const result = await createProjectAction({ name, description, color });
      if (!result.success) {
        setError(result.error ?? "Failed to create project");
        return;
      }
      setName("");
      setDescription("");
      setIsOpen(false);
      router.push(`/projects/${result.project.id}`);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Failed to create project");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <Button type="button" variant="primary" size="sm" onClick={openModal} className="gap-1.5">
        <Plus className="h-3.5 w-3.5" /> Create Project
      </Button>

      <Dialog open={isOpen} onOpenChange={(open) => !isSubmitting && setIsOpen(open)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader><DialogTitle>Create New Project</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
            {error && (
              <div className="flex items-start gap-2 break-all rounded-inputs border border-red-200 bg-red-50 p-2.5 text-red-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" /> <span>{error}</span>
              </div>
            )}

            <div className="space-y-1">
              <label className="block font-medium text-charcoal">Project Name</label>
              <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g., Project A — Mobile App" required />
            </div>

            <div className="space-y-1">
              <label className="block font-medium text-charcoal">Description (Optional)</label>
              <Textarea value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Project scope, goals, or client details..." rows={2} />
            </div>

            <div className="space-y-1.5">
              <label className="block font-medium text-charcoal" htmlFor="project-color">Project Color</label>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button id="project-color" type="button" variant="outline" size="sm" className="w-full justify-between text-xs font-normal">
                    <span className="flex min-w-0 items-center gap-2">
                      <span aria-hidden="true" className="h-4 w-4 shrink-0 rounded-full border border-black/10" style={{ backgroundColor: color }} />
                      <span>{PROJECT_COLOR_PALETTE.find((swatch) => swatch.hex === color)?.name ?? "Custom color"}</span>
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent side="bottom" align="start" sideOffset={4} avoidCollisions={false} className="z-[60] max-h-60 w-[var(--radix-dropdown-menu-trigger-width)] overflow-y-auto">
                  {PROJECT_COLOR_PALETTE.map((swatch) => {
                    const isUsed = normalizedUsed.has(swatch.hex.toUpperCase());
                    const isSelected = color.toUpperCase() === swatch.hex.toUpperCase();
                    return (
                      <DropdownMenuItem key={swatch.hex} onSelect={() => setColor(swatch.hex)} className="gap-2 text-xs">
                        <span aria-hidden="true" className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/10" style={{ backgroundColor: swatch.hex }} />
                        <span className="flex-1">{swatch.name}</span>
                        {isUsed && <span className="text-[10px] text-amber-700">Already in use</span>}
                        {isSelected && <Check className="h-3.5 w-3.5" />}
                      </DropdownMenuItem>
                    );
                  })}
                </DropdownMenuContent>
              </DropdownMenu>
              {normalizedUsed.has(color.toUpperCase()) && <p className="text-[11px] text-amber-700">This color is already in use by another project.</p>}
            </div>

            <p className="text-[11px] text-steel">You can assign the team lead and members from the project details page after creation.</p>

            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setIsOpen(false)} disabled={isSubmitting}>Cancel</Button>
              <Button type="submit" variant="primary" size="sm" disabled={isSubmitting || name.trim().length < 2}>
                {isSubmitting ? "Creating..." : "Create Project"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
