export const ALL_PROJECT_STRUCTURES = "__all_project_structures__";

let activeProjectId: string | null = null;
let activeStructureId: string | null = null;
let activeStructureName: string | null = null;
let defaultStructureId: string | null = null;
let projectStructureReadOnly = false;

export function setProjectStructureContext(
  projectId: string | null,
  structureId: string | null,
  structureName: string | null = null,
  defaultId: string | null = null,
  readOnly = false,
): void {
  activeProjectId = projectId;
  activeStructureId = structureId;
  activeStructureName = structureName;
  defaultStructureId = defaultId;
  projectStructureReadOnly = readOnly;
}

export function getProjectStructureContext(
  projectId: string,
): string | undefined {
  return activeProjectId === projectId ? activeStructureId || undefined : undefined;
}

export function isAllStructuresSelected(projectId: string): boolean {
  return getProjectStructureContext(projectId) === ALL_PROJECT_STRUCTURES;
}

export function getProjectStructureContextName(projectId: string): string | undefined {
  return activeProjectId === projectId ? activeStructureName || undefined : undefined;
}

export function getDefaultProjectStructureId(projectId: string): string | undefined {
  return activeProjectId === projectId ? defaultStructureId || undefined : undefined;
}

export function isProjectStructureReadOnly(projectId: string): boolean {
  return activeProjectId === projectId && projectStructureReadOnly;
}
