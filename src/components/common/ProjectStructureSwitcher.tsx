import React, { useState } from "react";
import { Check, Layers3, Pencil, Plus, X } from "lucide-react";
import { useProjectStore } from "@/stores/useProjectStore";
import { useStructureStore } from "@/stores/useStructureStore";
import { ALL_PROJECT_STRUCTURES } from "@/lib/projectStructureContext";
import { useAuthStore } from "@/stores/useAuthStore";
import { getRoleLevel } from "@/lib/permissions";

export const ProjectStructureSwitcher: React.FC = () => {
  const activeProject = useProjectStore((state) => state.activeProject);
  const {
    projectId,
    structures,
    activeStructureId,
    isSetupReadOnly,
    isLoading,
    error,
    setupWarning,
    selectStructure,
    createStructure,
    renameStructure,
    loadProjectStructures,
  } = useStructureStore();
  const [isCreating, setIsCreating] = useState(false);
  const [isManaging, setIsManaging] = useState(false);
  const [editingStructureId, setEditingStructureId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const currentUser = useAuthStore((state) => state.currentUser);
  const canEditNames = getRoleLevel(currentUser?.role) >= 2;

  if (!activeProject) return null;

  const loading = isLoading || projectId !== activeProject.id;
  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    try {
      await createStructure(name, description || undefined);
      setName("");
      setDescription("");
      setIsCreating(false);
    } catch (createError) {
      setFormError(
        createError instanceof Error
          ? createError.message
          : "Unable to create structure.",
      );
    }
  };

  const beginRename = (structureId: string, structureName: string) => {
    setEditingStructureId(structureId);
    setName(structureName);
    setEditError(null);
  };

  const handleRename = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingStructureId) return;
    setEditError(null);
    try {
      await renameStructure(editingStructureId, name);
      setEditingStructureId(null);
      setName("");
    } catch (renameError) {
      setEditError(
        renameError instanceof Error
          ? renameError.message
          : "Unable to rename structure.",
      );
    }
  };

  return (
    <div className="px-3 py-3 border-b border-slate-100 dark:border-slate-800/80 space-y-2">
      <label
        htmlFor="project-structure-select"
        className="flex items-center gap-1.5 text-[9px] font-mono uppercase tracking-wider text-slate-400"
      >
        <Layers3 className="w-3 h-3" />
        Project Structure
      </label>
      <select
        id="project-structure-select"
        value={activeStructureId || ""}
        disabled={loading || Boolean(error)}
        onChange={(event) => selectStructure(event.target.value)}
        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 outline-none focus:border-brand-500 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
      >
        {structures.map((structure) => (
          <option key={structure.id} value={structure.id}>
            {structure.name}
          </option>
        ))}
        <option value={ALL_PROJECT_STRUCTURES}>All Structures — overview</option>
      </select>
      {activeStructureId === ALL_PROJECT_STRUCTURES && (
        <p className="text-[10px] leading-relaxed text-amber-700 dark:text-amber-300">
          Overview mode is read-only. Select one structure to make changes.
        </p>
      )}
      {isSetupReadOnly && (
        <p className="text-[10px] leading-relaxed text-amber-700 dark:text-amber-300">
          Structure setup is pending. This project is read-only until a project
          administrator initializes it.
        </p>
      )}
      {error && <p className="text-[10px] text-rose-600">{error}</p>}
      {setupWarning && (
        <div className="space-y-1">
          <p className="text-[10px] leading-relaxed text-amber-700 dark:text-amber-300">
            {setupWarning}
          </p>
          {canEditNames && (
            <button
              type="button"
              onClick={() =>
                loadProjectStructures(activeProject.id, activeProject.companyId, true)
              }
              disabled={loading}
              className="text-[10px] font-semibold text-brand-600 hover:text-brand-700 disabled:opacity-50 dark:text-brand-400"
            >
              Retry structure setup
            </button>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={() => setIsManaging((value) => !value)}
        disabled={loading || structures.length === 0}
        className="w-full text-left text-[10px] font-semibold text-slate-500 hover:text-brand-600 disabled:opacity-50 dark:text-slate-400"
      >
        {isManaging ? "Hide structures" : `Manage structures (${structures.length})`}
      </button>
      {isManaging && (
        <div className="space-y-1 rounded-lg border border-slate-200 p-2 dark:border-slate-700">
          {structures.map((structure) => (
            <div
              key={structure.id}
              className="flex items-center justify-between gap-2"
            >
              {editingStructureId === structure.id ? (
                <form
                  onSubmit={handleRename}
                  className="flex min-w-0 flex-1 items-center gap-1"
                >
                  <input
                    autoFocus
                    required
                    maxLength={120}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    aria-label={`Rename ${structure.name}`}
                    className="min-w-0 flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-[10px] text-slate-800 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <button
                    type="submit"
                    aria-label="Save structure name"
                    className="rounded p-1 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingStructureId(null);
                      setEditError(null);
                    }}
                    aria-label="Cancel renaming structure"
                    className="rounded p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </form>
              ) : (
                <>
                  <span className="min-w-0 truncate text-[10px] text-slate-700 dark:text-slate-200">
                    {structure.name}
                  </span>
                  {canEditNames && (
                    <button
                      type="button"
                      onClick={() => beginRename(structure.id, structure.name)}
                      aria-label={`Edit ${structure.name} name`}
                      className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-brand-600 dark:hover:bg-slate-800"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                  )}
                </>
              )}
            </div>
          ))}
          {editError && <p className="text-[10px] text-rose-600">{editError}</p>}
          {!canEditNames && (
            <p className="text-[10px] text-slate-500 dark:text-slate-400">
              Structure names can be edited by a project administrator.
            </p>
          )}
        </div>
      )}

      {isCreating ? (
        <form onSubmit={handleCreate} className="space-y-2">
          <input
            autoFocus
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Structure name"
            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
          <input
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Description (optional)"
            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
          {formError && (
            <p className="text-[10px] text-rose-600">{formError}</p>
          )}
          <div className="flex gap-2">
            <button
              type="submit"
              className="flex-1 rounded-lg bg-brand-600 px-2.5 py-2 text-xs font-semibold text-white hover:bg-brand-700"
            >
              Add structure
            </button>
            <button
              type="button"
              onClick={() => {
                setIsCreating(false);
                setFormError(null);
              }}
              aria-label="Cancel adding structure"
              className="rounded-lg border border-slate-200 px-2.5 py-2 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setIsCreating(true)}
          disabled={loading || Boolean(error) || isSetupReadOnly}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-2.5 py-2 text-xs font-medium text-slate-600 hover:border-brand-500 hover:text-brand-600 disabled:opacity-60 dark:border-slate-700 dark:text-slate-300"
        >
          <Plus className="h-3.5 w-3.5" />
          Add structure
        </button>
      )}
    </div>
  );
};
