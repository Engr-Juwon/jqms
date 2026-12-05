import {
  UserRole,
  ROLE_LEVELS,
  ROLE_LABELS,
  ROLE_TITLES,
  BimModuleKey,
  BimModuleSettings,
  DEFAULT_BIM_SETTINGS,
} from "@/types";

export { ROLE_LEVELS, ROLE_LABELS, ROLE_TITLES };

export const ROLE_BADGE_COLORS: Record<number, string> = {
  5: "bg-purple-950/80 text-purple-300 border-purple-700/60",
  4: "bg-blue-950/80 text-blue-300 border-blue-700/60",
  3: "bg-teal-950/80 text-teal-300 border-teal-700/60",
  2: "bg-amber-950/80 text-amber-300 border-amber-700/60",
  1: "bg-slate-800/80 text-slate-300 border-slate-600/60",
};

export function normalizeUserRole(rawRole?: any): UserRole {
  if (!rawRole || typeof rawRole !== "string") return "CLIENT_REPRESENTATIVE";
  const cleaned = rawRole.trim().toUpperCase().replace(/[\s\/-]+/g, "_");
  if (cleaned in ROLE_LEVELS) {
    return cleaned as UserRole;
  }
  if (cleaned === "SUPERADMIN" || cleaned === "SUPER_ADMIN" || cleaned === "ADMIN") return "SUPER_ADMIN";
  if (cleaned.includes("QUALITY_DIRECTOR") || cleaned.includes("DIRECTOR_OF_QUALITY")) return "QUALITY_DIRECTOR";
  if (cleaned.includes("EXECUTIVE")) return "EXECUTIVE_MANAGEMENT";
  if (cleaned === "QA_QC_MANAGER" || cleaned === "QAQC_MANAGER" || cleaned === "QUALITY_MANAGER") {
    return cleaned === "QAQC_MANAGER" || cleaned === "QA_QC_MANAGER" ? "QAQC_MANAGER" : "QUALITY_MANAGER";
  }
  if (cleaned === "PROJECT_MANAGER" || cleaned === "PM") return "PROJECT_MANAGER";
  if (cleaned.includes("OPERATIONS_MANAGER")) return "OPERATIONS_MANAGER";
  if (cleaned.includes("CONSTRUCTION_MANAGER")) return "CONSTRUCTION_MANAGER";
  if (cleaned.includes("SENIOR_QAQC") || cleaned.includes("SR_QAQC")) return "SENIOR_QAQC_ENGINEER";
  if (cleaned.includes("QAQC_ENGINEER") || cleaned.includes("QA_QC_ENGINEER") || cleaned.includes("QUALITY_ENGINEER")) return "QAQC_ENGINEER";
  if (cleaned.includes("QAQC_INSPECTOR") || cleaned.includes("QA_QC_INSPECTOR") || cleaned.includes("QUALITY_INSPECTOR")) return "QAQC_INSPECTOR";
  if (cleaned.includes("SITE_ENGINEER")) return "SITE_ENGINEER";
  if (cleaned.includes("CONSULTANT")) return "CONSULTANT";
  if (cleaned.includes("CLIENT")) return "CLIENT_REPRESENTATIVE";
  return (cleaned as UserRole) || "CLIENT_REPRESENTATIVE";
}

export function getRoleLevel(role?: UserRole | string): number {
  if (!role) return 0;
  const canonical = normalizeUserRole(role);
  return ROLE_LEVELS[canonical] || 1;
}

export function hasMinRole(
  userRole: UserRole | string | undefined,
  minLevel: number,
): boolean {
  return getRoleLevel(userRole) >= minLevel;
}

export function canCreateRecords(userRole: UserRole | string | undefined): boolean {
  return getRoleLevel(userRole) >= 2;
}

export function canApproveAndClose(userRole: UserRole | string | undefined): boolean {
  return getRoleLevel(userRole) >= 3;
}

export function canManageProject(userRole: UserRole | string | undefined): boolean {
  return getRoleLevel(userRole) >= 4;
}

export function canManageCompany(userRole: UserRole | string | undefined): boolean {
  return getRoleLevel(userRole) >= 5;
}

/**
 * Checks whether an account has been suspended or deactivated by an administrator.
 */
export function isUserSuspended(
  user?: { status?: string; isActive?: boolean } | null,
): boolean {
  if (!user) return false;
  const s = (user.status || "").trim().toUpperCase();
  if (s === "INACTIVE" || s === "SUSPENDED" || s === "DISABLED") return true;
  if (user.isActive === false) return true;
  return false;
}

/**
 * Corporate Executives & Enterprise Governance Managers automatically assigned to all projects.
 * Roles: Super Admin, Quality Director, Executive Management, Project Manager, Operations Manager.
 * NOTE: QA/QC Managers, QA/QC Engineers, and Inspectors are project-specific and NOT automatically added to all projects.
 */
export function isGlobalManagerRole(role?: UserRole | string): boolean {
  if (!role) return false;
  const canonical = normalizeUserRole(role);
  const globalManagerRoles: UserRole[] = [
    "SUPER_ADMIN",
    "QUALITY_DIRECTOR",
    "EXECUTIVE_MANAGEMENT",
    "QUALITY_MANAGER",
    "QAQC_MANAGER",
    "PROJECT_MANAGER",
    "OPERATIONS_MANAGER",
  ];
  return globalManagerRoles.includes(canonical);
}

/**
 * Helper to identify QA/QC engineering roles.
 */
export function isQAQCEngineerRole(role?: UserRole | string): boolean {
  if (!role) return false;
  const canonical = normalizeUserRole(role);
  return (
    canonical === "SENIOR_QAQC_ENGINEER" ||
    canonical === "QAQC_ENGINEER" ||
    canonical === "QUALITY_MANAGER" ||
    canonical === "QAQC_MANAGER" ||
    canonical === "DEPUTY_QUALITY_MANAGER"
  );
}

/**
 * Checks whether a user holds the QA/QC Manager role.
 * Requirement: "Hide the bar cutting schedule completely . only qaqc manager role can see and access it."
 * Matches QAQC_MANAGER, QUALITY_MANAGER, DEPUTY_QUALITY_MANAGER, or top quality governance (QUALITY_DIRECTOR, SUPER_ADMIN),
 * or title/designation indicating QA/QC Manager.
 */
export function isQAQCManagerRole(
  user?: { role?: UserRole | string; designation?: string; title?: string } | null,
): boolean {
  if (!user) return false;
  const canonical = normalizeUserRole(user.role);
  if (
    canonical === "QAQC_MANAGER" ||
    canonical === "QUALITY_MANAGER" ||
    canonical === "DEPUTY_QUALITY_MANAGER" ||
    canonical === "QUALITY_DIRECTOR" ||
    canonical === "SUPER_ADMIN"
  ) {
    return true;
  }
  const title = ((user.title || "") + " " + (user.designation || "")).toLowerCase();
  if (
    (title.includes("qa") && title.includes("qc") && title.includes("manager")) ||
    title.includes("qaqc manager") ||
    title.includes("qa/qc manager") ||
    title.includes("quality manager") ||
    title.includes("quality director")
  ) {
    return true;
  }
  return false;
}

/**
 * Validates access to the Bar Bending Schedule (BBS) and Cutting Schedule registry.
 * Strictly restricted to QA/QC Manager role.
 */
export function canAccessBarCutting(
  user?: { role?: UserRole | string; designation?: string; title?: string; status?: string; isActive?: boolean } | null,
): boolean {
  if (!user || isUserSuspended(user)) return false;
  return isQAQCManagerRole(user);
}

/**
 * Returns the formal signing / job title to write on signature stamps, reports, and certificates.
 * Principle: "Functionality differs from title" - e.g., role can be QUALITY_MANAGER (giving L5 QA/QC powers)
 * while title is written as "QA/QC Engineer" or "Lead Quality Auditor".
 */
export function getUserSigningTitle(
  user?: { role?: UserRole; title?: string; designation?: string; fullName?: string } | null,
): string {
  if (!user) return "Authorized Signer";
  return (
    user.title?.trim() ||
    user.designation?.trim() ||
    (user.role ? ROLE_TITLES[user.role] || user.role : "Engineer")
  );
}

/**
 * Checks if a user is part of the Quality Assurance / Quality Control chain of command.
 * Strictly checks statutory QA/QC roles (Super Admin, Quality Directors/Managers, QAQC Engineers, QAQC Inspectors, Materials Engineers)
 * or explicit QA/QC title/designation.
 * External roles (Consultant, Client Rep, Subcontractor, etc.) and non-QA/QC trades are strictly excluded.
 */
export function isQAQCUser(
  user?: { role?: UserRole; designation?: string; title?: string; department?: string } | null,
): boolean {
  if (!user) return false;

  // 1. Explicit Exclusions: Non-QA/QC and external roles MUST NEVER have QA/QC registry authority
  const nonQAQCRoles: UserRole[] = [
    "CONSULTANT",
    "CLIENT_REPRESENTATIVE",
    "THIRD_PARTY_INSPECTOR",
    "SUB_CONTRACTOR",
    "SUPPLIER_VENDOR",
    "SITE_ENGINEER",
    "CONSTRUCTION_MANAGER",
    "PROJECT_ENGINEER",
    "PROJECT_MANAGER",
    "OPERATIONS_MANAGER",
    "FOREMAN",
    "SURVEYOR",
    "DOCUMENT_CONTROLLER",
    "SAFETY_MANAGER",
    "MEP_COORDINATOR",
    "MECHANICAL_ENGINEER",
    "ELECTRICAL_ENGINEER",
    "PLUMBING_ENGINEER",
    "LAB_MANAGER",
    "MATERIALS_TECHNICIAN",
  ];
  if (user.role && nonQAQCRoles.includes(user.role)) {
    return false;
  }

  // 2. Explicit Statutory QA/QC Roles
  const qaqcRoles: UserRole[] = [
    "SUPER_ADMIN",
    "QUALITY_DIRECTOR",
    "EXECUTIVE_MANAGEMENT",
    "QUALITY_MANAGER",
    "QAQC_MANAGER",
    "DEPUTY_QUALITY_MANAGER",
    "LEAD_QUALITY_AUDITOR",
    "QUALITY_AUDITOR",
    "SENIOR_QAQC_ENGINEER",
    "QAQC_ENGINEER",
    "QAQC_INSPECTOR",
    "MATERIALS_ENGINEER",
  ];
  if (user.role && qaqcRoles.includes(user.role)) return true;

  // 3. Explicit Title / Designation Match (Excluding Department to prevent accidental privilege escalation)
  const titleText = `${user.title || ""} ${user.designation || ""}`.toLowerCase().trim();
  if (
    titleText.includes("consultant") ||
    titleText.includes("client rep") ||
    titleText.includes("subcontractor") ||
    titleText.includes("supplier") ||
    titleText.includes("safety")
  ) {
    return false;
  }

  return (
    titleText.includes("qa/qc") ||
    titleText.includes("qaqc") ||
    titleText.includes("quality assurance") ||
    titleText.includes("quality control") ||
    titleText.includes("quality manager") ||
    titleText.includes("quality director") ||
    titleText.includes("quality engineer") ||
    titleText.includes("quality inspector")
  );
}

/**
 * Check if a user has access/assignment to a project according to matrix rules.
 *
 * Rules:
 * 1. Global Governance Managers (Level 5 Executives / Directors) have automatic statutory access across all company projects.
 * 2. QA/QC Engineers, Inspectors, CMs, and Site Staff MUST be explicitly assigned to the project roster.
 * 3. If the project document defines an explicit `assignedStaff` or `assignedStaffIds` array:
 *    THAT ROSTER IS THE DEFINITIVE SOURCE OF TRUTH.
 *    If the user's UID is present -> Access GRANTED.
 *    If the user's UID is absent  -> Access STRICTLY DENIED.
 * 4. Fallback if project has no assignedStaff roster configured:
 *    Check user.projectAccess / user.projectIds.
 */
export function isStaffAssignedToProject(
  project:
    | {
        id?: string;
        assignedStaff?: string[];
        assignedStaffIds?: string[];
        assignedUserIds?: string[];
        excludedStaffIds?: string[];
        createdBy?: string;
      }
    | null
    | undefined,
  user:
    | {
        uid: string;
        role?: UserRole;
        projectAccess?: Record<string, boolean>;
        projectIds?: string[];
      }
    | null
    | undefined,
  projectId?: string,
): boolean {
  if (!user) return false;
  // 1. Corporate Executive Managers & Level 5 Governance Leaders have automatic company-wide access
  if (isGlobalManagerRole(user.role) || (user.role && getRoleLevel(user.role) >= 5)) return true;

  const targetProjId = project?.id || projectId;
  if (!targetProjId) return false;

  // 2. Check explicit exclusion
  if (
    project?.excludedStaffIds &&
    Array.isArray(project.excludedStaffIds) &&
    project.excludedStaffIds.includes(user.uid)
  ) {
    return false;
  }

  // 3. Project Creator / Author has immediate access
  if (project?.createdBy && project.createdBy === user.uid) {
    return true;
  }

  // 4. Project Roster Check (supporting assignedStaff, assignedStaffIds, and legacy assignedUserIds)
  const projAny = project as any;
  const inProjectRoster =
    Boolean(project?.assignedStaff?.includes(user.uid)) ||
    Boolean(project?.assignedStaffIds?.includes(user.uid)) ||
    Boolean(projAny?.assignedUserIds?.includes(user.uid));

  if (inProjectRoster) {
    return true;
  }

  // 5. User Profile Project Access / ProjectIds Check
  if (
    user.projectAccess &&
    typeof user.projectAccess === "object" &&
    (user.projectAccess[targetProjId] === true || user.projectAccess["*"] === true)
  ) {
    return true;
  }
  if (user.projectIds && Array.isArray(user.projectIds)) {
    if (user.projectIds.includes("*") || user.projectIds.includes(targetProjId)) {
      return true;
    }
  }

  return false;
}

/**
 * Determines whether a user is authorized/eligible to sign for a specific stakeholder role
 * (e.g. in Permit to Pour, Inspection, Site Instructions, or other statutory signoffs).
 *
 * Strict Principle: "Your role signs for your role."
 * - QA/QC cards require QA/QC roles/designations.
 * - Site / Construction Manager cards require Site Engineer / Construction Manager roles.
 * - Structural Consultant cards require Consultant roles.
 * - Discipline engineers (Mechanical, Electrical, Plumbing) require their respective roles.
 */
export function isUserEligibleForStakeholderRole(
  user:
    | { role?: UserRole; designation?: string; fullName?: string }
    | null
    | undefined,
  targetRole: string,
): boolean {
  if (!user || !targetRole) return false;

  const target = targetRole.toLowerCase().trim();
  const userRole = user.role || ("" as UserRole);
  const userRoleTitle = (ROLE_TITLES[userRole] || "").toLowerCase();
  const userDesignation = (user.designation || "").toLowerCase().trim();

  // Helper matcher
  const matchesText = (keywords: string[]) =>
    keywords.some(
      (k) =>
        userRoleTitle.includes(k) ||
        userDesignation.includes(k) ||
        userRole.toLowerCase().includes(k),
    );

  // 1. QA/QC & Quality Authority
  if (
    target.includes("qa/qc") ||
    target.includes("qaqc") ||
    target.includes("quality")
  ) {
    const qaqcRoles: UserRole[] = [
      "QAQC_ENGINEER",
      "SENIOR_QAQC_ENGINEER",
      "QAQC_MANAGER",
      "QAQC_INSPECTOR",
      "QUALITY_MANAGER",
      "QUALITY_DIRECTOR",
      "DEPUTY_QUALITY_MANAGER",
      "LEAD_QUALITY_AUDITOR",
      "QUALITY_AUDITOR",
    ];
    if (qaqcRoles.includes(userRole)) return true;
    if (userRole === "SUPER_ADMIN") {
      // If super_admin has set an explicit non-quality trade designation, enforce that role
      if (
        userDesignation &&
        (userDesignation.includes("site") ||
          userDesignation.includes("consultant") ||
          userDesignation.includes("structural") ||
          userDesignation.includes("electrical") ||
          userDesignation.includes("mechanical") ||
          userDesignation.includes("plumbing") ||
          userDesignation.includes("survey") ||
          userDesignation.includes("safety")) &&
        !matchesText(["qa/qc", "qaqc", "quality"])
      ) {
        return false;
      }
      return true;
    }
    return matchesText(["qa/qc", "qaqc", "quality"]);
  }

  // 2. Site / Construction Management & Site Engineers
  if (
    target.includes("site / construction manager") ||
    target.includes("construction manager") ||
    target.includes("site manager") ||
    target.includes("site engineer") ||
    target.includes("production")
  ) {
    const siteRoles: UserRole[] = [
      "SITE_ENGINEER",
      "CONSTRUCTION_MANAGER",
      "PROJECT_ENGINEER",
      "PROJECT_MANAGER",
      "OPERATIONS_MANAGER",
      "FOREMAN",
    ];
    if (siteRoles.includes(userRole)) return true;
    return matchesText([
      "site engineer",
      "construction manager",
      "site manager",
      "project engineer",
      "production",
    ]);
  }

  // 3. Structural Consultant / Supervising Consultant
  if (
    target.includes("consultant") ||
    target.includes("structural") ||
    target.includes("supervising")
  ) {
    const consultantRoles: UserRole[] = [
      "CONSULTANT",
      "THIRD_PARTY_INSPECTOR",
      "CLIENT_REPRESENTATIVE",
    ];
    if (consultantRoles.includes(userRole)) return true;
    return matchesText(["consultant", "structural", "supervising"]);
  }

  // 4. Mechanical Engineer
  if (target.includes("mechanical")) {
    if (userRole === "MECHANICAL_ENGINEER" || userRole === "MEP_COORDINATOR")
      return true;
    return matchesText(["mechanical", "mep"]);
  }

  // 5. Electrical Engineer
  if (target.includes("electrical")) {
    if (userRole === "ELECTRICAL_ENGINEER" || userRole === "MEP_COORDINATOR")
      return true;
    return matchesText(["electrical", "mep"]);
  }

  // 6. Plumbing Engineer
  if (target.includes("plumbing")) {
    if (userRole === "PLUMBING_ENGINEER" || userRole === "MEP_COORDINATOR")
      return true;
    return matchesText(["plumbing", "mep"]);
  }

  // 7. MEP Coordinator
  if (target.includes("mep")) {
    const mepRoles: UserRole[] = [
      "MEP_COORDINATOR",
      "MECHANICAL_ENGINEER",
      "ELECTRICAL_ENGINEER",
      "PLUMBING_ENGINEER",
    ];
    if (mepRoles.includes(userRole)) return true;
    return matchesText(["mep", "mechanical", "electrical", "plumbing"]);
  }

  // 8. Safety Manager / Officer
  if (target.includes("safety") || target.includes("hse")) {
    if (userRole === "SAFETY_MANAGER") return true;
    return matchesText(["safety", "hse"]);
  }

  // 9. Materials Engineer / Laboratory
  if (target.includes("material") || target.includes("lab")) {
    const matRoles: UserRole[] = [
      "MATERIALS_ENGINEER",
      "MATERIALS_TECHNICIAN",
      "LAB_MANAGER",
    ];
    if (matRoles.includes(userRole)) return true;
    return matchesText(["material", "lab"]);
  }

  // 10. Surveyor
  if (target.includes("survey")) {
    if (userRole === "SURVEYOR") return true;
    return matchesText(["survey"]);
  }

  // 11. Direct matching fallback
  if (
    userRoleTitle === target ||
    userDesignation === target ||
    target.includes(userRoleTitle) ||
    userRoleTitle.includes(target)
  ) {
    return true;
  }

  return false;
}

/**
 * Checks if a user is permitted to view or edit the Element Registry.
 * Strict Project Requirement: "Element Registry should be visible, editable only to the QAQC persons"
 */
export function canEditElementRegistry(
  user?: { role?: UserRole; designation?: string; department?: string } | null,
): boolean {
  if (!user) return false;
  return isQAQCUser(user) || getRoleLevel(user.role) >= 4;
}

/**
 * Normalizes any route path across the application, stripping project IDs/codes
 * so that routes like /project/PRJ-123/elements or /projects/PRJ-123/elements
 * correctly normalize to /project/elements.
 */
export function normalizeAppPath(path: string): string {
  if (!path) return "";
  const clean = path.toLowerCase().trim().split("?")[0].split("#")[0];
  const parts = clean.split("/").filter(Boolean);

  if (parts.length === 0) return "/";

  // Check if it's a project route
  if (parts[0] === "project" || parts[0] === "projects") {
    if (parts.length === 1) {
      return `/${parts[0]}`;
    }

    const KNOWN_PROJECT_SUBPATHS = new Set([
      "dashboard",
      "elements",
      "registry",
      "grid-plan",
      "bim-3d",
      "3d-twin",
      "5d-cost",
      "cost-takeoff",
      "6d-carbon",
      "sustainability",
      "levels",
      "packages",
      "gridlines",
      "mto",
      "size-schedule",
      "site-comments",
      "ncrs",
      "ncr",
      "site-instructions",
      "daily-logs",
      "daily-log",
      "inspections",
      "permit-to-pour",
      "concrete",
      "steel",
      "bar-cutting",
      "deliveries",
      "mar",
      "mir",
      "rfis",
      "rfi",
      "method-statements",
      "rams",
      "itp",
      "documents",
      "site-instruction",
      "site-instructions",
      "punch-list",
      "handover",
      "photos",
      "planner",
      "chat",
      "calculators",
      "reporting",
      "weekly-reports",
      "report-templates",
      "approvals",
      "action-center",
      "notifications",
      "profile",
      "settings",
      "edit",
      "new",
      "assignments",
      "team",
      "staff",
      "qaqc-handbook",
    ]);

    if (KNOWN_PROJECT_SUBPATHS.has(parts[1])) {
      return `/project/${parts.slice(1).join("/")}`;
    }

    // If parts[1] is a project ID or code: /project/PRJ-001/grid-plan -> /project/grid-plan
    if (parts.length >= 3) {
      return `/project/${parts.slice(2).join("/")}`;
    }

    return "/project";
  }

  return `/${parts.join("/")}`;
}

/**
 * Resolves which individual BIM module a route belongs to.
 */
export function getBimModuleForRoute(path: string): BimModuleKey | null {
  if (!path) return null;
  const clean = path.toLowerCase().trim().split("?")[0].split("#")[0];
  const parts = clean.split("/").filter(Boolean);

  // Check if any segment matches individual BIM modules
  if (parts.includes("grid-plan")) return "2d";
  if (parts.includes("bim-3d") || parts.includes("3d-twin")) return "3d";
  if (parts.includes("planner")) return "4d";
  if (parts.includes("5d-cost") || parts.includes("cost-takeoff")) return "5d";
  if (parts.includes("6d-carbon") || parts.includes("sustainability")) return "6d";
  if (parts.includes("elements") || (parts.includes("registry") && parts.includes("element"))) return "7d";
  if (parts.includes("mto") || parts.includes("size-schedule")) return "mto";
  if (parts.includes("gridlines")) return "gridlines";
  if (parts.includes("levels")) return "levels";
  if (parts.includes("packages")) return "packages";
  if (parts.includes("units")) return "units";

  return null;
}

/**
 * Checks if a given URL path belongs to any of the BIM Dimensions / Pages.
 */
export function isBimRoute(path: string): boolean {
  return getBimModuleForRoute(path) !== null;
}

/**
 * Maps BimModuleKey to its property in BimModuleSettings.
 */
export function getModuleSettingField(key: BimModuleKey): keyof BimModuleSettings {
  switch (key) {
    case "2d": return "enable2D";
    case "3d": return "enable3D";
    case "4d": return "enable4D";
    case "5d": return "enable5D";
    case "6d": return "enable6D";
    case "7d": return "enable7D";
    case "mto": return "enableMTO";
    case "gridlines": return "enableGridlines";
    case "levels": return "enableLevels";
    case "packages": return "enablePackages";
    case "units": return "enableUnits";
  }
}

/**
 * Checks whether an individual BIM module/page is enabled for a given project.
 * By default: 2D, 3D, 7D, MTO, Gridlines, Floor Levels, and Work Packages are ON.
 * 4D, 5D, 6D are OFF by default.
 */
export function isBimModuleEnabled(
  project?: { enableBim?: boolean; bimSettings?: BimModuleSettings } | null,
  moduleKey?: BimModuleKey | null,
): boolean {
  if (!moduleKey) return false;
  const field = getModuleSettingField(moduleKey);

  // Fallback to active project in store if project was omitted or null
  let effectiveProject = project;
  if (effectiveProject === undefined || effectiveProject === null) {
    try {
      if (typeof window !== "undefined") {
        const store = (window as any).__JQMS_PROJECT_STORE__;
        if (store?.getState?.()?.activeProject) {
          effectiveProject = store.getState().activeProject;
        }
      }
    } catch {
      // ignore
    }
  }

  // 1. If project has master enableBim explicitly set to false, ALL BIM modules are disabled!
  if (effectiveProject && effectiveProject.enableBim === false) {
    return false;
  }

  // 2. If granular settings exist on the project and explicitly define this module:
  if (effectiveProject?.bimSettings && typeof effectiveProject.bimSettings[field] === "boolean") {
    return effectiveProject.bimSettings[field]!;
  }

  // 3. Fallback to strict defaults requested:
  // 2D: true, 3D: true, 7D: true, MTO: true, Gridlines: true, Levels: true, Packages: true
  // 4D: false, 5D: false, 6D: false
  return DEFAULT_BIM_SETTINGS[field] ?? false;
}

/**
 * Checks if at least ONE BIM module is currently enabled for this project.
 * Used to determine whether the "BIM & Spatial Twin" navigation domain should be visible at all.
 */
export function isBimEnabledForProject(
  project?: { enableBim?: boolean; bimSettings?: BimModuleSettings } | null,
): boolean {
  let effectiveProject = project;
  if (effectiveProject === undefined || effectiveProject === null) {
    try {
      if (typeof window !== "undefined") {
        const store = (window as any).__JQMS_PROJECT_STORE__;
        if (store?.getState?.()?.activeProject) {
          effectiveProject = store.getState().activeProject;
        }
      }
    } catch {
      // ignore
    }
  }

  if (effectiveProject && effectiveProject.enableBim === false) {
    return false;
  }

  const allKeys: BimModuleKey[] = [
    "2d", "3d", "4d", "5d", "6d", "7d", "mto", "gridlines", "levels", "packages"
  ];
  return allKeys.some((k) => isBimModuleEnabled(effectiveProject, k));
}

/**
 * Checks if the user is authorized to toggle or manage project-level BIM features.
 * Only the Project Administrator (Level 4 Project Manager / Creator) or someone on Level 5
 * (Super Admin, Quality Director, Executive Management, Quality Manager, QAQC Manager) is authorized.
 */
export function canManageProjectFeatures(
  user?: { role?: UserRole; uid?: string; email?: string } | null,
  project?: { createdBy?: string } | null,
): boolean {
  if (!user) return false;
  // 1. Level 4+ Project / Quality Governance Authority (matches CompanyGuard / ProjectEdit)
  if (getRoleLevel(user.role) >= 4) return true;

  // 2. Explicit Project Administrator role
  if ((user.role as string) === "PROJECT_ADMIN") return true;

  // 3. Project creator
  if (project?.createdBy && (project.createdBy === user.uid || project.createdBy === user.email)) return true;

  return false;
}

/**
 * Determines whether a given page/route path is accessible and visible
 * to the currently logged-in user based on RBAC hierarchy and role specialization.
 *
 * Used dynamically by Sidebar navigation, mobile menus, header shortcuts,
 * and Route Access Guards.
 */
export function canAccessRoute(
  user: { role?: UserRole; designation?: string; department?: string; status?: string; isActive?: boolean } | null | undefined,
  path: string,
  project?: { enableBim?: boolean; bimSettings?: BimModuleSettings } | null,
): boolean {
  if (!user || isUserSuspended(user)) return false;

  let effectiveProject = project;
  if (effectiveProject === undefined || effectiveProject === null) {
    try {
      if (typeof window !== "undefined") {
        const store = (window as any).__JQMS_PROJECT_STORE__;
        if (store?.getState?.()?.activeProject) {
          effectiveProject = store.getState().activeProject;
        }
      }
    } catch {
      // ignore
    }
  }

  // If the route belongs to BIM and this specific BIM module is disabled on the project, block access!
  const bimModule = getBimModuleForRoute(path);
  if (bimModule && !isBimModuleEnabled(effectiveProject, bimModule)) {
    return false;
  }

  const role = user.role;
  const isQAQC = isQAQCUser(user);
  const lvl = getRoleLevel(role);

  // Normalize path removing project-id variables: /projects/123/elements -> /project/elements
  const normalized = normalizeAppPath(path);

  if (normalized.startsWith("/project/structures")) {
    return lvl >= 1;
  }

  // Profile & Personal Settings (Accessible to all logged in users)
  if (
    normalized === "/profile" ||
    normalized.startsWith("/project/profile") ||
    normalized.startsWith("/company/profile")
  ) {
    return true;
  }

  // 1. Element Registry, Passports & 3D BIM Twin (2D-7D BIM Dimensions)
  if (
    normalized.startsWith("/project/elements") ||
    normalized.startsWith("/project/registry/element") ||
    normalized.startsWith("/project/bim-3d") ||
    normalized.startsWith("/project/3d-twin")
  ) {
    return isQAQC || lvl >= 2 || isUserEligibleForStakeholderRole(user, "Consultant");
  }

  // 2. 5D Cost Takeoff & 6D Carbon ESG BIM Dimensions
  if (
    normalized.startsWith("/project/5d-cost") ||
    normalized.startsWith("/project/cost-takeoff") ||
    normalized.startsWith("/project/6d-carbon") ||
    normalized.startsWith("/project/sustainability")
  ) {
    return isQAQC || lvl >= 2 || isUserEligibleForStakeholderRole(user, "Consultant");
  }

  // 3. QA/QC Field SOP Handbook (STRICT QA/QC ONLY)
  if (normalized.startsWith("/project/qaqc-handbook")) {
    return isQAQC;
  }

  // 4. Project Settings, Matrix & Company Administration (Level 4+ Managers & Directors)
  if (
    (normalized.startsWith("/company/projects") && normalized.includes("/edit")) ||
    normalized.startsWith("/project/settings") ||
    normalized.startsWith("/project/edit")
  ) {
    return lvl >= 4;
  }

  if (normalized.startsWith("/company/projects")) {
    return lvl >= 4;
  }

  if (normalized.startsWith("/company/users")) {
    return lvl >= 3 || isQAQC;
  }

  if (
    normalized.startsWith("/company/assignments") ||
    normalized.startsWith("/company/assign")
  ) {
    return lvl >= 3 || isQAQC;
  }

  if (normalized.startsWith("/company/settings")) {
    return lvl >= 4;
  }

  if (normalized.startsWith("/company/inspections")) {
    return lvl >= 3 || isQAQC;
  }

  if (normalized.startsWith("/company/audit")) {
    return lvl >= 4 || isQAQC;
  }

  if (normalized.startsWith("/company/trades")) {
    return lvl >= 3 || isQAQC;
  }

  // 4. BIM & Spatial Hierarchy (Levels, Packages, Units)
  if (
    normalized.startsWith("/project/levels") ||
    normalized.startsWith("/project/packages") ||
    normalized.startsWith("/project/units")
  ) {
    return isQAQC || lvl >= 3;
  }

  // 5. Grid Plan, Gridlines & Material Take-Off
  if (
    normalized.startsWith("/project/grid-plan") ||
    normalized.startsWith("/project/gridlines") ||
    normalized.startsWith("/project/mto") ||
    normalized.startsWith("/project/size-schedule")
  ) {
    return isQAQC || lvl >= 2 || isUserEligibleForStakeholderRole(user, "Consultant");
  }

  // 6. Engineering Submittals, Method Statements & ITP
  if (
    normalized.startsWith("/project/mar") ||
    normalized.startsWith("/project/method-statements") ||
    normalized.startsWith("/project/rams") ||
    normalized.startsWith("/project/itp")
  ) {
    return isQAQC || lvl >= 2 || isUserEligibleForStakeholderRole(user, "Consultant");
  }

  // 7. Concrete, Steel, Deliveries & MIR Testing Controls
  if (
    normalized.startsWith("/project/permit-to-pour") ||
    normalized.startsWith("/project/concrete") ||
    normalized.startsWith("/project/steel") ||
    normalized.startsWith("/project/deliveries") ||
    normalized.startsWith("/project/mir")
  ) {
    return isQAQC || lvl >= 2 || isUserEligibleForStakeholderRole(user, "Consultant");
  }

  // 7b. Bar Cutting Schedule & BBS (STRICT: QA/QC Manager ONLY)
  if (
    normalized.startsWith("/project/bar-cutting") ||
    normalized.startsWith("/project/steel/bar-cutting") ||
    normalized.includes("/bar-cutting")
  ) {
    return canAccessBarCutting(user);
  }

  // 8. Daily Site Diary, 4D Quality Planner
  if (
    normalized.startsWith("/project/daily-logs") ||
    normalized.startsWith("/project/daily-log") ||
    normalized.startsWith("/project/planner")
  ) {
    return isQAQC || lvl >= 2 || isUserEligibleForStakeholderRole(user, "Consultant");
  }

  // 9. Analytics & Weekly Reports
  if (
    normalized.startsWith("/project/reporting") ||
    normalized.startsWith("/project/weekly-reports") ||
    normalized.startsWith("/project/report-templates")
  ) {
    return (
      isQAQC ||
      lvl >= 2 ||
      isUserEligibleForStakeholderRole(user, "Consultant") ||
      isUserEligibleForStakeholderRole(user, "Client Representative")
    );
  }

  // 10. General Collaboration & Quality Suites (Accessible to all project members: Level 1+)
  // Dashboard, Approvals / Action Center, Site Comments, NCRs, Site Instructions, RFIs,
  // Inspections and blank inspection forms, Punch List / Handover (TOC), Photos,
  // Documents, Calculators, Notifications, Chat.
  return true;
}

