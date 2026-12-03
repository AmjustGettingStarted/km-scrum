"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DropdownSelect } from "@/components/ui/dropdown-select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ProjectTeamManagement } from "@/components/projects/ProjectTeamManagement";
import {
  createProjectUrlAction,
  deleteProjectResourceAction,
  getProjectResourceCredentialsAction,
  updateProjectApkMetadataAction,
  updateProjectUrlAction,
} from "@/services/project.service";
import { ArrowLeft, ArrowRight, ExternalLink, Eye, EyeOff, FileArchive, Link2, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { formatDate } from "@/lib/utils";
import { TASK_STATUS_META } from "@/lib/task-status-meta";
import type { TaskStatus } from "@prisma/client";

type Environment = "MAIN" | "TEST";
type ResourceType = "URL" | "APK";
type ProjectResourceItem = {
  id: string;
  project_id: string;
  resource_type: ResourceType;
  environment: Environment;
  title: string;
  description: string | null;
  url: string | null;
  file_name: string | null;
  file_size: number | null;
  credentials_visible_to_members: boolean;
  canViewCredentials: boolean;
  hasCredentials: boolean;
  canManage: boolean;
  created_by_id: string;
  created_by: { id: string; full_name: string };
  created_at: Date | string;
};

const TASK_STATUSES: { value: TaskStatus; label: string }[] = [
  { value: "TO_DO", label: TASK_STATUS_META.TO_DO.label },
  { value: "IN_PROGRESS", label: TASK_STATUS_META.IN_PROGRESS.label },
  { value: "PENDING", label: TASK_STATUS_META.PENDING.label },
  { value: "TESTING", label: TASK_STATUS_META.TESTING.label },
  { value: "RELEASED", label: TASK_STATUS_META.RELEASED.label },
  { value: "COMPLETED", label: TASK_STATUS_META.COMPLETED.label },
];

function formatBytes(size: number | null) {
  if (size === null) return "";
  return size >= 1024 * 1024
    ? `${(size / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(size / 1024))} KB`;
}

export function ProjectDetailsView({
  project,
  allUsers,
  projectLeads,
}: {
  project: any;
  allUsers: { id: string; full_name: string; username: string; role: string }[];
  projectLeads: { id: string; full_name: string; username: string; role: string }[];
}) {
  const router = useRouter();
  const [statusFilter, setStatusFilter] = useState<"ALL" | TaskStatus>("ALL");
  const [resourceDialogOpen, setResourceDialogOpen] = useState(false);
  const [resourceType, setResourceType] = useState<ResourceType>("URL");
  const [environment, setEnvironment] = useState<Environment>("TEST");
  const [editingResource, setEditingResource] = useState<ProjectResourceItem | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [url, setUrl] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [credentialsVisibleToMembers, setCredentialsVisibleToMembers] = useState(false);
  const [clearCredentials, setClearCredentials] = useState(false);
  const [apkFile, setApkFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const filteredTasks = useMemo(
    () => statusFilter === "ALL"
      ? project.tasks
      : project.tasks.filter((task: any) => task.status === statusFilter),
    [project.tasks, statusFilter]
  );

  const openCreateResource = (nextEnvironment: Environment, nextType: ResourceType) => {
    setEditingResource(null);
    setEnvironment(nextEnvironment);
    setResourceType(nextType);
    setTitle("");
    setDescription("");
    setUrl("");
    setUsername("");
    setPassword("");
    setCredentialsVisibleToMembers(false);
    setClearCredentials(false);
    setApkFile(null);
    setFormError(null);
    setResourceDialogOpen(true);
  };

  const openEditResource = (resource: ProjectResourceItem) => {
    setEditingResource(resource);
    setEnvironment(resource.environment);
    setResourceType(resource.resource_type);
    setTitle(resource.title);
    setDescription(resource.description ?? "");
    setUrl(resource.url ?? "");
    setUsername("");
    setPassword("");
    setCredentialsVisibleToMembers(resource.credentials_visible_to_members);
    setClearCredentials(false);
    setApkFile(null);
    setFormError(null);
    setResourceDialogOpen(true);
  };

  const handleResourceSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSubmitting(true);
    setFormError(null);
    try {
      if (resourceType === "URL") {
        const result = editingResource
          ? await updateProjectUrlAction({
              resourceId: editingResource.id,
              title,
              description,
              url,
              username,
              password,
              credentialsVisibleToMembers,
              clearCredentials,
            })
          : await createProjectUrlAction({
              projectId: project.id,
              environment,
              title,
              description,
              url,
              username,
              password,
              credentialsVisibleToMembers,
            });
        if (!result.success) {
          setFormError(result.error ?? "Could not save URL");
          return;
        }
      } else {
        if (!editingResource && !apkFile) {
          setFormError("Select an APK file to upload");
          return;
        }
        if (apkFile) {
          const formData = new FormData();
          formData.set("title", title);
          formData.set("description", description);
          formData.set("environment", environment);
          if (editingResource) formData.set("resourceId", editingResource.id);
          formData.set("file", apkFile);
          const response = await fetch(`/api/projects/${project.id}/resources/upload`, {
            method: "POST",
            body: formData,
          });
          const result = await response.json();
          if (!response.ok || !result.success) {
            setFormError(result.error ?? "APK upload failed");
            return;
          }
        } else if (editingResource) {
          const result = await updateProjectApkMetadataAction({ resourceId: editingResource.id, title, description });
          if (!result.success) {
            setFormError(result.error ?? "Could not update APK details");
            return;
          }
        }
      }
      setResourceDialogOpen(false);
      router.refresh();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Could not save project resource");
    } finally {
      setIsSubmitting(false);
    }
  };

  const resourcesFor = (selectedEnvironment: Environment) =>
    project.resources.filter((resource: ProjectResourceItem) => resource.environment === selectedEnvironment);

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5 pb-10">
      <Link href="/projects" className="inline-flex items-center gap-1.5 text-xs font-medium text-steel hover:text-electric-blue">
        <ArrowLeft className="h-3.5 w-3.5" /> Projects
      </Link>

      <Card className="overflow-hidden p-0">
        <div className="h-2 w-full" style={{ backgroundColor: project.color }} />
        <div className="flex flex-wrap items-start justify-between gap-3 p-5">
          <div>
            <div className="mb-1 flex items-center gap-2 text-xs text-steel">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: project.color }} />
              <span className="font-mono font-semibold">{project.code}</span>
            </div>
            <h1 className="text-2xl font-medium tracking-tight text-charcoal">{project.name}</h1>
            {project.description && <p className="mt-1 max-w-3xl text-sm text-steel">{project.description}</p>}
          </div>
          <Link href={`/tasks?project=${project.id}`} className="inline-flex items-center gap-1 text-xs font-medium text-electric-blue hover:underline">
            View project tasks <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </Card>

      <ProjectTeamManagement project={project} allUsers={allUsers} projectLeads={projectLeads} />

      <Card className="p-0 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ash bg-paper-mist/40 px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-charcoal">Project Tasks ({filteredTasks.length})</h2>
            <p className="mt-0.5 text-[11px] text-steel">{project.tasks.length} non-archived task{project.tasks.length === 1 ? "" : "s"}</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-steel">Status</span>
            <DropdownSelect
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as "ALL" | TaskStatus)}
              aria-label="Filter project tasks by status"
              className="h-8 min-w-36 text-xs"
            >
              <option value="ALL">All</option>
              {TASK_STATUSES.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}
            </DropdownSelect>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="bg-paper-mist/30 text-[10px] font-semibold uppercase tracking-wider text-steel">
              <tr>
                <th className="px-4 py-3">Task</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Assignee</th><th className="px-4 py-3">Scheduled</th><th className="px-4 py-3">Due</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ash">
              {filteredTasks.length === 0 ? (
                <tr><td colSpan={6} className="py-10 text-center italic text-fog">No tasks match this status.</td></tr>
              ) : filteredTasks.map((task: any) => {
                const canOpenTask = project.current_user_role !== "DEVELOPER" || task.assigned_to_id === project.current_user_id;
                return (
                  <tr key={task.id} className="hover:bg-paper-mist/30">
                    <td className="px-4 py-3">
                      {canOpenTask ? (
                        <Link href={`/tasks/${task.id}`} className="font-medium text-charcoal hover:text-electric-blue hover:underline">
                          <span className="mr-1.5 font-mono text-steel">{task.task_code}</span>{task.title}
                        </Link>
                      ) : <span><span className="mr-1.5 font-mono text-steel">{task.task_code}</span>{task.title}</span>}
                    </td>
                    <td className="px-4 py-3"><Badge variant="outline" className="inline-flex items-center gap-1.5 text-[10px]"><span aria-hidden="true" className={`h-2 w-2 rounded-full ${TASK_STATUS_META[task.status as TaskStatus].accentColor}`} />{TASK_STATUS_META[task.status as TaskStatus].label}</Badge></td>
                    <td className="px-4 py-3 text-steel">{task.priority}</td>
                    <td className="px-4 py-3 text-charcoal">{task.assigned_to?.full_name ?? "Unassigned"}</td>
                    <td className="px-4 py-3 text-steel">{formatDate(task.scheduled_date)}</td>
                    <td className="px-4 py-3 text-steel">{task.due_date ? formatDate(task.due_date) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {(["MAIN", "TEST"] as Environment[]).map((currentEnvironment) => {
        const canAdd = currentEnvironment === "MAIN" ? project.canManageMainResources : true;
        const resources = resourcesFor(currentEnvironment);
        return (
          <Card key={currentEnvironment} className="p-0 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ash bg-paper-mist/30 px-4 py-3">
              <div>
                <h2 className="text-sm font-semibold text-charcoal">{currentEnvironment === "MAIN" ? "Main" : "Test"} URLs & APKs</h2>
                <p className="text-[11px] text-steel">{currentEnvironment === "MAIN" ? "Production resources managed by the project lead or workspace managers." : "Development and test resources."}</p>
              </div>
              {canAdd && (
                <div className="flex gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => openCreateResource(currentEnvironment, "URL")}>
                    <Plus className="h-3.5 w-3.5" /> Add URL
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => openCreateResource(currentEnvironment, "APK")}>
                    <Plus className="h-3.5 w-3.5" /> Upload APK
                  </Button>
                </div>
              )}
            </div>
            <div className="grid gap-3 p-4 md:grid-cols-2">
              {resources.length === 0 ? (
                <p className="py-5 text-xs italic text-fog">No {currentEnvironment.toLowerCase()} resources added yet.</p>
              ) : resources.map((resource: ProjectResourceItem) => (
                <ProjectResourceCard
                  key={resource.id}
                  resource={resource}
                  projectId={project.id}
                  onEdit={() => openEditResource(resource)}
                  onDeleted={() => router.refresh()}
                />
              ))}
            </div>
          </Card>
        );
      })}

      <Dialog open={resourceDialogOpen} onOpenChange={(open) => !isSubmitting && setResourceDialogOpen(open)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingResource ? "Edit" : "Add"} {environment.toLowerCase()} {resourceType === "URL" ? "URL" : "APK"}</DialogTitle>
            <DialogDescription>Resources are visible to project members. Credentials are shared with members only when enabled; otherwise only the project lead, Scrum Masters, and Managers can view them.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleResourceSubmit} className="space-y-3">
            {formError && <p role="alert" className="text-xs text-red-700">{formError}</p>}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-charcoal">Environment</label>
                <DropdownSelect value={environment} disabled={Boolean(editingResource)} onChange={(event) => setEnvironment(event.target.value as Environment)} className="w-full h-9 text-sm">
                  <option value="MAIN">Main</option><option value="TEST">Test</option>
                </DropdownSelect>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-charcoal">Resource Type</label>
                <DropdownSelect value={resourceType} disabled={Boolean(editingResource)} onChange={(event) => setResourceType(event.target.value as ResourceType)} className="w-full h-9 text-sm">
                  <option value="URL">URL</option><option value="APK">APK</option>
                </DropdownSelect>
              </div>
            </div>
            <div className="space-y-1"><label className="text-xs font-medium text-charcoal">Title</label><Input value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={160} /></div>
            <div className="space-y-1"><label className="text-xs font-medium text-charcoal">Description (Optional)</label><Textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={2} maxLength={2000} /></div>
            {resourceType === "URL" ? (
              <>
                <div className="space-y-1"><label className="text-xs font-medium text-charcoal">Web URL</label><Input type="text" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://example.com" required /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1"><label className="text-xs font-medium text-charcoal">Username</label><Input autoComplete="off" value={username} onChange={(event) => setUsername(event.target.value)} placeholder={editingResource ? "Leave blank to keep" : "Optional"} /></div>
                  <div className="space-y-1"><label className="text-xs font-medium text-charcoal">Password</label><Input type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder={editingResource ? "Leave blank to keep" : "Optional"} /></div>
                </div>
                {(username || password || (editingResource && editingResource.canViewCredentials)) && (
                  <>
                    <label className="flex items-center gap-2 text-xs text-charcoal">
                      <input type="checkbox" checked={credentialsVisibleToMembers} onChange={(event) => setCredentialsVisibleToMembers(event.target.checked)} />
                      Show credentials to all project members
                    </label>
                    {editingResource && <label className="flex items-center gap-2 text-xs text-red-700"><input type="checkbox" checked={clearCredentials} onChange={(event) => setClearCredentials(event.target.checked)} />Remove saved credentials</label>}
                    {editingResource && <p className="text-[10px] text-fog">Existing password is never filled into this form.</p>}
                  </>
                )}
              </>
            ) : (
              <div className="space-y-1"><label className="text-xs font-medium text-charcoal">{editingResource ? "Replace APK (Optional)" : "APK file"}</label><Input type="file" accept=".apk,application/vnd.android.package-archive" onChange={(event) => setApkFile(event.target.files?.[0] ?? null)} required={!editingResource} /><p className="text-[10px] text-fog">APK files up to 150 MB.</p></div>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" disabled={isSubmitting} onClick={() => setResourceDialogOpen(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={isSubmitting}>{isSubmitting ? "Saving..." : "Save Resource"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ProjectResourceCard({
  resource,
  projectId,
  onEdit,
  onDeleted,
}: {
  resource: ProjectResourceItem;
  projectId: string;
  onEdit: () => void;
  onDeleted: () => void;
}) {
  const [credentials, setCredentials] = useState<{ username: string; password: string } | null>(null);
  const [credentialsError, setCredentialsError] = useState<string | null>(null);
  const [showCredentials, setShowCredentials] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteReason, setDeleteReason] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const toggleCredentials = async () => {
    if (showCredentials) {
      setShowCredentials(false);
      return;
    }
    if (!credentials) {
      const result = await getProjectResourceCredentialsAction(resource.id);
      if (!result.success) {
        setCredentialsError(result.error ?? "Could not load credentials");
        return;
      }
      setCredentials(result.credentials ?? null);
    }
    setShowCredentials(true);
  };

  const confirmDelete = async () => {
    setIsDeleting(true);
    setDeleteError(null);
    try {
      const result = await deleteProjectResourceAction(resource.id, deleteReason);
      if (!result.success) {
        setDeleteError(result.error ?? "Could not delete resource");
        return;
      }
      setDeleteOpen(false);
      onDeleted();
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : "Could not delete resource");
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Card className="p-3.5 space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2">
          {resource.resource_type === "URL" ? <Link2 className="mt-0.5 h-4 w-4 shrink-0 text-electric-blue" /> : <FileArchive className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />}
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-charcoal">{resource.title}</p>
            <p className="text-[10px] text-fog">Added by {resource.created_by.full_name} · {formatDate(resource.created_at)}</p>
          </div>
        </div>
        <div className="flex shrink-0 gap-1">
          {resource.canManage && <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-[11px]" onClick={onEdit}>Edit</Button>}
          {resource.canManage && <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-red-700" aria-label="Delete resource" onClick={() => setDeleteOpen(true)}><Trash2 className="h-3.5 w-3.5" /></Button>}
        </div>
      </div>
      {resource.description && <p className="text-xs text-steel">{resource.description}</p>}
      {resource.resource_type === "URL" && resource.url ? (
        <a href={resource.url} target="_blank" rel="noreferrer" className="inline-flex max-w-full items-center gap-1 truncate text-xs text-electric-blue hover:underline">
          <span className="truncate">{resource.url}</span><ExternalLink className="h-3 w-3 shrink-0" />
        </a>
      ) : (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <a href={`/api/projects/${projectId}/resources/${resource.id}/download`} className="font-medium text-electric-blue hover:underline">Download APK</a>
          <span className="text-fog">{resource.file_name} · {formatBytes(resource.file_size)}</span>
        </div>
      )}
      {resource.resource_type === "URL" && resource.canViewCredentials && (
        <div className="border-t border-ash/70 pt-2">
          <Button type="button" variant="outline" size="sm" className="h-7 text-[11px]" onClick={toggleCredentials}>
            {showCredentials ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
            {showCredentials ? "Hide credentials" : "Show credentials"}
          </Button>
          {showCredentials && credentials && <p className="mt-2 break-all font-mono text-[11px] text-charcoal">Username: {credentials.username}<br />Password: {credentials.password}</p>}
          {credentialsError && <p className="mt-1 text-[11px] text-red-700">{credentialsError}</p>}
        </div>
      )}
      {resource.resource_type === "URL" && resource.hasCredentials && !resource.canViewCredentials && (
        <p className="inline-flex items-center gap-1 text-[10px] text-fog"><ShieldCheck className="h-3 w-3" />Credentials are restricted to team leads, Scrum Masters, and Managers.</p>
      )}

      <Dialog open={deleteOpen} onOpenChange={(open) => !isDeleting && setDeleteOpen(open)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Delete project resource?</DialogTitle><DialogDescription>Delete “{resource.title}” from the {resource.environment.toLowerCase()} environment. Enter a reason; this will be recorded in User Activity.</DialogDescription></DialogHeader>
          {deleteError && <p role="alert" className="text-xs text-red-700">{deleteError}</p>}
          <div className="space-y-1"><label className="text-xs font-medium text-charcoal">Deletion reason</label><Textarea value={deleteReason} onChange={(event) => setDeleteReason(event.target.value)} minLength={5} maxLength={1000} rows={3} required /></div>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" disabled={isDeleting} onClick={() => setDeleteOpen(false)}>Cancel</Button>
            <Button type="button" variant="destructive" size="sm" disabled={isDeleting || deleteReason.trim().length < 5} onClick={confirmDelete}>{isDeleting ? "Deleting..." : "Confirm Delete"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
