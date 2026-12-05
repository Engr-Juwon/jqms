import { create } from "zustand";
import { ProjectStructure } from "@/types";
import { dbService } from "@/lib/db";
import { useProjectStore } from "@/stores/useProjectStore";
import { getRoleLevel } from "@/lib/permissions";
import { registerLogoutCleanup, useAuthStore } from "@/stores/useAuthStore";
import {
  ALL_PROJECT_STRUCTURES,
  setProjectStructureContext,
} from "@/lib/projectStructureContext";

interface StructureState {
  projectId: string | null;
  structures: ProjectStructure[];
  activeStructureId: string | null;
  isSetupReadOnly: boolean;
  isLoading: boolean;
  error: string | null;
  setupWarning: string | null;
  loadProjectStructures: (
    projectId: string,
    companyId: string,
    force?: boolean,
  ) => Promise<void>;
  selectStructure: (structureId: string) => void;
  createStructure: (name: string, description?: string) => Promise<void>;
  renameStructure: (structureId: string, name: string) => Promise<void>;
  replicateStructure: (
    sourceStructureId: string,
    destinationStructureId: string,
  ) => Promise<{ totalRecords: number; collectionCounts: Record<string, number> }>;
  deleteStructure: (structureId: string) => Promise<void>;
  resetProjectStructures: () => void;
}

let structureLoadGeneration = 0;

function getStoredStructureId(projectId: string): string | null {
  try {
    return window.localStorage.getItem(`jqms_active_structure_${projectId}`);
  } catch {
    return null;
  }
}

function storeStructureId(projectId: string, structureId: string): void {
  try {
    window.localStorage.setItem(
      `jqms_active_structure_${projectId}`,
      structureId,
    );
  } catch {
    // The active selection remains available for the current session.
  }
}

interface StoredLevelSelection {
  id?: string;
  name?: string;
}

function getStoredLevelSelection(
  projectId: string,
  structureId: string,
): StoredLevelSelection | null {
  try {
    const raw = window.localStorage.getItem(
      `jqms_current_level_${projectId}_${structureId}`,
    );
    return raw ? (JSON.parse(raw) as StoredLevelSelection) : null;
  } catch {
    return null;
  }
}

function getLevelSelection(
  projectId: string,
  structureId: string | null,
  defaultStructureId: string,
): StoredLevelSelection {
  if (!structureId || structureId === ALL_PROJECT_STRUCTURES) return {};
  const saved = getStoredLevelSelection(projectId, structureId);
  if (saved) return saved;
  if (structureId !== defaultStructureId) return {};

  const project =
    useProjectStore.getState().projects.find((item) => item.id === projectId) ||
    useProjectStore.getState().activeProject;
  const selection = {
    id: project?.currentLevelId,
    name: project?.currentLevelName,
  };
  if (selection.id) {
    try {
      window.localStorage.setItem(
        `jqms_current_level_${projectId}_${structureId}`,
        JSON.stringify(selection),
      );
    } catch {
      // The project's existing default level remains available in memory.
    }
  }
  return selection;
}

export const useStructureStore = create<StructureState>((set, get) => ({
  projectId: null,
  structures: [],
  activeStructureId: null,
  isSetupReadOnly: false,
  isLoading: false,
  error: null,
  setupWarning: null,

  loadProjectStructures: async (projectId, companyId, force = false) => {
    if (!force && get().projectId === projectId && get().structures.length > 0) return;
    const generation = ++structureLoadGeneration;
    set({
      projectId,
      structures: [],
      activeStructureId: null,
      isSetupReadOnly: false,
      isLoading: true,
      error: null,
      setupWarning: null,
    });
    setProjectStructureContext(projectId, null, null);
    try {
      const structures = await dbService.ensureProjectStructureSetup(
        projectId,
        companyId,
      );
      if (generation !== structureLoadGeneration) return;
      const storedId = getStoredStructureId(projectId);
      const selectedId =
        storedId === ALL_PROJECT_STRUCTURES ||
        structures.some((structure) => structure.id === storedId)
          ? storedId
          : (structures.find((structure) => structure.isDefault) || structures[0])
              ?.id || null;
      const defaultStructureId =
        (structures.find((structure) => structure.isDefault) || structures[0])
          ?.id || "";
      const needsSetup = structures.some(
        (structure) =>
          structure.id === defaultStructureId &&
          (structure.migrationVersion || 0) < 1,
      );
      const isSetupReadOnly =
        needsSetup &&
        getRoleLevel(useAuthStore.getState().currentUser?.role) < 2;
      set({
        projectId,
        structures,
        activeStructureId: selectedId,
        isLoading: false,
        isSetupReadOnly,
      });
      setProjectStructureContext(
        projectId,
        selectedId,
        structures.find((structure) => structure.id === selectedId)?.name || null,
        defaultStructureId || null,
        isSetupReadOnly,
      );
      const levelSelection = getLevelSelection(
        projectId,
        selectedId,
        defaultStructureId,
      );
      useProjectStore
        .getState()
        .setCurrentStructureLevel(levelSelection.id, levelSelection.name);
      if (selectedId) storeStructureId(projectId, selectedId);
    } catch (error) {
      if (generation !== structureLoadGeneration) return;
      console.warn(
        "Project structure setup failed; opening existing project data in read-only mode.",
        error,
      );
      const existingStructures = await dbService.getProjectStructures(
        projectId,
        companyId,
      );
      const structures =
        existingStructures.length > 0
          ? existingStructures
          : [
              {
                id: projectId,
                projectId,
                companyId,
                name: "Main Structure",
                isDefault: true,
                migrationVersion: 0,
                createdAt: Date.now(),
                updatedAt: Date.now(),
              },
            ];
      const defaultStructure =
        structures.find((structure) => structure.isDefault) || structures[0];
      const storedId = getStoredStructureId(projectId);
      const selectedId =
        storedId === ALL_PROJECT_STRUCTURES ||
        structures.some((structure) => structure.id === storedId)
          ? storedId
          : defaultStructure.id;
      const detail =
        error instanceof Error && error.message
          ? ` (${error.message})`
          : "";
      set({
        projectId,
        structures,
        activeStructureId: selectedId,
        isLoading: false,
        isSetupReadOnly: true,
        error: null,
        setupWarning:
          `Structure setup is incomplete. Existing project data remains available read-only; ` +
          `no existing records were deleted.${detail}`,
      });
      setProjectStructureContext(
        projectId,
        selectedId,
        structures.find((structure) => structure.id === selectedId)?.name || null,
        defaultStructure.id,
        true,
      );
      const levelSelection = getLevelSelection(
        projectId,
        selectedId,
        defaultStructure.id,
      );
      useProjectStore
        .getState()
        .setCurrentStructureLevel(levelSelection.id, levelSelection.name);
      if (selectedId) storeStructureId(projectId, selectedId);
    }
  },

  selectStructure: (structureId) => {
    const { projectId, structures, isSetupReadOnly } = get();
    if (!projectId) return;
    if (
      structureId !== ALL_PROJECT_STRUCTURES &&
      !structures.some((structure) => structure.id === structureId)
    ) {
      throw new Error("The selected structure does not belong to this project.");
    }
    const defaultStructureId =
      (structures.find((structure) => structure.isDefault) || structures[0])
        ?.id || "";
    set({ activeStructureId: structureId });
    setProjectStructureContext(
      projectId,
      structureId,
      structures.find((structure) => structure.id === structureId)?.name || null,
      defaultStructureId || null,
      isSetupReadOnly,
    );
    const levelSelection = getLevelSelection(
      projectId,
      structureId,
      defaultStructureId,
    );
    useProjectStore
      .getState()
      .setCurrentStructureLevel(levelSelection.id, levelSelection.name);
    storeStructureId(projectId, structureId);
  },

  createStructure: async (name, description) => {
    const { projectId, structures, isSetupReadOnly } = get();
    if (isSetupReadOnly) {
      throw new Error(
        "A project administrator must initialize structures before adding one.",
      );
    }
    const activeProject = useProjectStore.getState().activeProject;
    if (!projectId || !activeProject || activeProject.id !== projectId) {
      throw new Error("Select a project before adding a structure.");
    }
    const structure = await dbService.createProjectStructure(
      projectId,
      activeProject.companyId,
      name,
      description,
    );
    const nextStructures = [...structures, structure].sort((a, b) =>
      a.name.localeCompare(b.name),
    );
    set({ structures: nextStructures });
    get().selectStructure(structure.id);
  },

  renameStructure: async (structureId, name) => {
    const { projectId, structures, activeStructureId, isSetupReadOnly } = get();
    const structure = structures.find((item) => item.id === structureId);
    if (!projectId || !structure) {
      throw new Error("The selected structure could not be found.");
    }
    const savedStructure = await dbService.saveProjectStructure({
      ...structure,
      name,
    });
    const nextStructures = structures
      .map((item) => (item.id === structureId ? savedStructure : item))
      .sort((a, b) => a.name.localeCompare(b.name));
    set({ structures: nextStructures });
    if (activeStructureId === structureId) {
      const defaultStructure =
        nextStructures.find((item) => item.isDefault) || nextStructures[0];
      setProjectStructureContext(
        projectId,
        structureId,
        savedStructure.name,
        defaultStructure?.id || null,
        isSetupReadOnly,
      );
    }
  },

  replicateStructure: async (sourceStructureId, destinationStructureId) => {
    const { projectId, structures, isSetupReadOnly } = get();
    const activeProject = useProjectStore.getState().activeProject;
    if (isSetupReadOnly) {
      throw new Error("Complete structure setup before replicating structures.");
    }
    if (!projectId || !activeProject || activeProject.id !== projectId) {
      throw new Error("Select a project before replicating a structure.");
    }
    if (
      !structures.some((structure) => structure.id === sourceStructureId) ||
      !structures.some((structure) => structure.id === destinationStructureId)
    ) {
      throw new Error("The source or destination structure could not be found.");
    }
    return dbService.replicateProjectStructure(
      projectId,
      activeProject.companyId,
      sourceStructureId,
      destinationStructureId,
    );
  },

  deleteStructure: async (structureId) => {
    const { projectId, structures, activeStructureId, isSetupReadOnly } = get();
    if (!projectId) {
      throw new Error("Select a project before deleting a structure.");
    }
    if (isSetupReadOnly) {
      throw new Error("Complete structure setup before deleting a structure.");
    }
    const target = structures.find((structure) => structure.id === structureId);
    if (!target) {
      throw new Error("The selected structure could not be found.");
    }
    await dbService.deleteProjectStructure(
      projectId,
      structureId,
      target.companyId,
    );
    const nextStructures = structures.filter(
      (structure) => structure.id !== structureId,
    );
    set({ structures: nextStructures });
    if (activeStructureId === structureId) {
      const defaultStructure =
        nextStructures.find((structure) => structure.isDefault) ||
        nextStructures[0];
      if (defaultStructure) get().selectStructure(defaultStructure.id);
    }
  },

  resetProjectStructures: () => {
    structureLoadGeneration += 1;
    set({
      projectId: null,
      structures: [],
      activeStructureId: null,
      isSetupReadOnly: false,
      isLoading: false,
      error: null,
      setupWarning: null,
    });
    setProjectStructureContext(null, null, null);
  },
}));

registerLogoutCleanup(() =>
  useStructureStore.getState().resetProjectStructures(),
);
