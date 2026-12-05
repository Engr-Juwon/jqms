import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  Building2,
  Check,
  Copy,
  Layers3,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { getRoleLevel } from "@/lib/permissions";
import { useAuthStore } from "@/stores/useAuthStore";
import { useProjectStore } from "@/stores/useProjectStore";
import { useStructureStore } from "@/stores/useStructureStore";

export const ProjectStructuresPage: React.FC = () => {
  const activeProject = useProjectStore((state) => state.activeProject);
  const currentUser = useAuthStore((state) => state.currentUser);
  const {
    projectId,
    structures,
    activeStructureId,
    isLoading,
    isSetupReadOnly,
    setupWarning,
    loadProjectStructures,
    createStructure,
    renameStructure,
    replicateStructure,
    deleteStructure,
  } = useStructureStore();
  const [newName, setNewName] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [replicationSourceId, setReplicationSourceId] = useState("");
  const [replicationDestinationId, setReplicationDestinationId] = useState("");
  const [replicationResult, setReplicationResult] = useState<string | null>(null);

  const roleLevel = getRoleLevel(currentUser?.role);
  const canManage = roleLevel >= 2;
  const canDelete = roleLevel >= 5;

  useEffect(() => {
    if (activeProject && projectId !== activeProject.id && !isLoading) {
      void loadProjectStructures(activeProject.id, activeProject.companyId);
    }
  }, [activeProject, projectId, isLoading, loadProjectStructures]);

  useEffect(() => {
    if (!replicationSourceId && activeStructureId) {
      setReplicationSourceId(activeStructureId);
    }
    if (
      structures.length > 1 &&
      (!replicationDestinationId ||
        replicationDestinationId === replicationSourceId)
    ) {
      setReplicationDestinationId(
        structures.find((structure) => structure.id !== replicationSourceId)?.id ||
          "",
      );
    }
  }, [
    activeStructureId,
    replicationDestinationId,
    replicationSourceId,
    structures,
  ]);

  if (!activeProject) return null;

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    setActionError(null);
    setIsSaving(true);
    try {
      await createStructure(newName, newDescription || undefined);
      setNewName("");
      setNewDescription("");
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : "Unable to create structure.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleRename = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingId) return;
    setActionError(null);
    setIsSaving(true);
    try {
      await renameStructure(editingId, editingName);
      setEditingId(null);
      setEditingName("");
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : "Unable to rename structure.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (structureId: string, structureName: string) => {
    const confirmed = window.confirm(
      `Delete "${structureName}"? Only empty structures can be deleted. Main Structure is protected.`,
    );
    if (!confirmed) return;
    setActionError(null);
    setIsSaving(true);
    try {
      await deleteStructure(structureId);
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : "Unable to delete structure.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleReplicate = async () => {
    const source = structures.find(
      (structure) => structure.id === replicationSourceId,
    );
    const destination = structures.find(
      (structure) => structure.id === replicationDestinationId,
    );
    if (!source || !destination || source.id === destination.id) {
      setActionError("Choose different source and destination structures.");
      return;
    }
    const confirmed = window.confirm(
      `Replicate all structure records from "${source.name}" to "${destination.name}"? This adds copies without replacing destination data. Existing report numbers, dates, statuses, and sign-offs are preserved; attachments continue to use their existing files. Repeating this action creates another copy.`,
    );
    if (!confirmed) return;

    setActionError(null);
    setReplicationResult(null);
    setIsSaving(true);
    try {
      const result = await replicateStructure(source.id, destination.id);
      setReplicationResult(
        result.totalRecords === 0
          ? `No records were found to copy from ${source.name}.`
          : `Replicated ${result.totalRecords} record${result.totalRecords === 1 ? "" : "s"} to ${destination.name}.`,
      );
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : "Unable to replicate structure.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <header className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start gap-4">
          <div className="rounded-xl bg-brand-50 p-3 text-brand-700 dark:bg-brand-950/50 dark:text-brand-300">
            <Building2 className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-600 dark:text-brand-400">
              {activeProject.name}
            </p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
              Structure management
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
              View and manage this project&apos;s structures. Structures with
              records cannot be deleted, and Main Structure is protected.
            </p>
          </div>
        </div>
      </header>

      {setupWarning && (
        <section className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          <p>{setupWarning}</p>
          {canManage && (
            <button
              type="button"
              onClick={() =>
                void loadProjectStructures(
                  activeProject.id,
                  activeProject.companyId,
                  true,
                )
              }
              disabled={isLoading}
              className="mt-2 font-semibold underline underline-offset-2 disabled:opacity-50"
            >
              Retry structure setup
            </button>
          )}
        </section>
      )}

      {actionError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200"
        >
          {actionError}
        </div>
      )}

      {canManage && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start gap-3">
            <div className="rounded-lg bg-indigo-50 p-2 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300">
              <Copy className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="font-semibold text-slate-900 dark:text-white">
                Replicate records between structures
              </h2>
              <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                Copy levels, grids, elements, and all structure-scoped reports
                and records. Existing destination data is kept. Report numbers
                and sign-offs are copied as-is, and attached files are shared.
              </p>
            </div>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto_1fr_auto] sm:items-end">
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Source structure
              <select
                value={replicationSourceId}
                onChange={(event) => {
                  setReplicationSourceId(event.target.value);
                  setReplicationResult(null);
                }}
                disabled={isSaving || isSetupReadOnly || structures.length < 2}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-500 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {structures.map((structure) => (
                  <option key={structure.id} value={structure.id}>
                    {structure.name}
                  </option>
                ))}
              </select>
            </label>
            <ArrowRight
              className="hidden h-4 w-4 text-slate-400 sm:block"
              aria-hidden="true"
            />
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Destination structure
              <select
                value={replicationDestinationId}
                onChange={(event) => {
                  setReplicationDestinationId(event.target.value);
                  setReplicationResult(null);
                }}
                disabled={isSaving || isSetupReadOnly || structures.length < 2}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-500 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {structures.map((structure) => (
                  <option key={structure.id} value={structure.id}>
                    {structure.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => void handleReplicate()}
              disabled={
                isSaving ||
                isSetupReadOnly ||
                structures.length < 2 ||
                !replicationSourceId ||
                !replicationDestinationId ||
                replicationSourceId === replicationDestinationId
              }
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <Copy className="h-4 w-4" />
              {isSaving ? "Replicating..." : "Replicate"}
            </button>
          </div>
          {replicationResult && (
            <p
              role="status"
              className="mt-3 text-sm font-medium text-emerald-700 dark:text-emerald-300"
            >
              {replicationResult}
            </p>
          )}
        </section>
      )}

      {canManage && !isSetupReadOnly && (
        <form
          onSubmit={handleCreate}
          className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-[1fr_1fr_auto]"
        >
          <input
            required
            maxLength={120}
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            placeholder="New structure name"
            aria-label="New structure name"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <input
            maxLength={2000}
            value={newDescription}
            onChange={(event) => setNewDescription(event.target.value)}
            placeholder="Description (optional)"
            aria-label="Structure description"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <button
            type="submit"
            disabled={isSaving}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            Add structure
          </button>
        </form>
      )}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h2 className="font-semibold text-slate-900 dark:text-white">
              Project structures
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {structures.length} structure{structures.length === 1 ? "" : "s"}
            </p>
          </div>
          <Layers3 className="h-5 w-5 text-slate-400" />
        </div>

        {isLoading ? (
          <p className="p-6 text-sm text-slate-500">Loading structures...</p>
        ) : structures.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">
            No structures are available for this project yet.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {structures.map((structure) => {
              const isMain =
                structure.isDefault ||
                structure.id === activeProject.id ||
                structure.name.trim().toLocaleLowerCase() === "main structure";
              const isEditing = editingId === structure.id;
              return (
                <article
                  key={structure.id}
                  className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <Layers3 className="mt-0.5 h-4 w-4 shrink-0 text-brand-600 dark:text-brand-400" />
                    <div className="min-w-0 flex-1">
                      {isEditing ? (
                        <form
                          onSubmit={handleRename}
                          className="flex max-w-lg items-center gap-2"
                        >
                          <input
                            autoFocus
                            required
                            maxLength={120}
                            value={editingName}
                            onChange={(event) =>
                              setEditingName(event.target.value)
                            }
                            aria-label={`Rename ${structure.name}`}
                            className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                          />
                          <button
                            type="submit"
                            disabled={isSaving}
                            aria-label="Save structure name"
                            className="rounded-lg p-2 text-emerald-600 hover:bg-emerald-50 disabled:opacity-50 dark:hover:bg-emerald-950"
                          >
                            <Check className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            aria-label="Cancel renaming"
                            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </form>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate font-semibold text-slate-900 dark:text-white">
                            {structure.name}
                          </h3>
                          {isMain && (
                            <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-brand-700 dark:bg-brand-950/50 dark:text-brand-300">
                              Main
                            </span>
                          )}
                          {activeStructureId === structure.id && (
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                              Active
                            </span>
                          )}
                        </div>
                      )}
                      {structure.description && (
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {structure.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {canManage && !isEditing && (
                      <button
                        type="button"
                        onClick={() => {
                          setActionError(null);
                          setEditingId(structure.id);
                          setEditingName(structure.name);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:border-brand-400 hover:text-brand-600 dark:border-slate-700 dark:text-slate-300"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Rename
                      </button>
                    )}
                    {canDelete && !isMain && !isEditing && (
                      <button
                        type="button"
                        onClick={() =>
                          void handleDelete(structure.id, structure.name)
                        }
                        disabled={isSaving || isSetupReadOnly}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {!canManage && (
          <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            You can view structures. Project administrators can create or rename
            them; only higher-level administrators can delete empty structures.
          </p>
        )}
      </section>
    </div>
  );
};
