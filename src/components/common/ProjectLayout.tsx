import React, { useEffect, Suspense } from "react";
import { Outlet, useParams, useLocation } from "react-router-dom";
import { Sidebar } from "./Sidebar";
import { Header } from "./Header";
import { MobileBottomNav } from "./MobileBottomNav";
import { FloatingPlannerReminder } from "@/components/planner/FloatingPlannerReminder";
import { Footer } from "./Footer";
import { useProjectStore } from "@/stores/useProjectStore";
import { useAuthStore } from "@/stores/useAuthStore";
import { useNavigationStore } from "@/stores/useNavigationStore";
import { PageLoadingFallback } from "./PageLoadingFallback";
import { OnboardingTour } from "@/components/onboarding/OnboardingTour";
import { useOnboardingStore } from "@/stores/useOnboardingStore";
import { AICopilotDrawer } from "@/components/ai/AICopilotDrawer";
import { resolveEffectiveCompanyId } from "@/lib/db";
import { useStructureStore } from "@/stores/useStructureStore";

export const ProjectLayout: React.FC = () => {
  const { projectId } = useParams<{ projectId: string }>();
  const location = useLocation();
  const isChatPage = location.pathname.includes("/chat");
  const currentUser = useAuthStore((s) => s.currentUser);
  const { selectProjectById, loadProjects, hasHydrated, activeProject } = useProjectStore();
  const {
    projectId: structuresProjectId,
    activeStructureId,
    isLoading: structuresLoading,
    error: structuresError,
    loadProjectStructures,
  } = useStructureStore();
  const isNavigating = useNavigationStore((s) => s.isNavigating);
  const checkAutoStart = useOnboardingStore((s) => s.checkAutoStart);

  useEffect(() => {
    let cancelled = false;
    async function syncWorkspace() {
      const compId =
        currentUser?.companyId ||
        useAuthStore.getState().company?.id ||
        resolveEffectiveCompanyId();
      if (!compId) return;
      if (!hasHydrated) {
        await loadProjects(compId, currentUser, projectId);
      } else if (projectId) {
        selectProjectById(projectId);
      }
      if (!cancelled && projectId) {
        selectProjectById(projectId);
      }
    }
    syncWorkspace();
    return () => {
      cancelled = true;
    };
  }, [currentUser?.companyId, currentUser?.uid, projectId, hasHydrated, loadProjects, selectProjectById]);

  useEffect(() => {
    if (!activeProject) return;
    loadProjectStructures(activeProject.id, activeProject.companyId).catch(
      (error) => console.error("Unable to initialize project structures:", error),
    );
  }, [
    activeProject?.id,
    activeProject?.companyId,
    loadProjectStructures,
  ]);

  // Auto-start tour for first-time users (desktop only)
  useEffect(() => {
    if (window.innerWidth >= 768) {
      checkAutoStart();
    }
  }, [checkAutoStart]);

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 antialiased selection:bg-brand-500 selection:text-white transition-colors duration-200">
      <Sidebar />
      <div className="flex-1 flex flex-col h-screen min-w-0 max-w-full overflow-hidden">
        <Header className="shrink-0 sticky top-0 z-40" />
        <main
          className={`flex-1 ${
            isChatPage
              ? "p-0 pb-0 overflow-hidden flex flex-col"
              : "p-3 sm:p-4 md:p-6 lg:p-8 pb-16 lg:pb-8 overflow-y-auto overflow-x-hidden flex flex-col scroll-smooth"
          } transition-opacity duration-200 ${
            isNavigating ? "opacity-60" : "opacity-100"
          }`}
        >
          <div
            className={`${
              isChatPage
                ? "w-full h-full min-w-0 flex-1 flex flex-col"
                : "max-w-7xl mx-auto w-full min-w-0 flex-1"
            }`}
          >
            {projectId && activeProject?.id !== projectId ? (
              <PageLoadingFallback />
            ) : activeProject &&
              structuresProjectId === activeProject.id &&
              structuresError ? (
              <div className="m-auto max-w-md rounded-xl border border-rose-200 bg-white p-6 text-center dark:border-rose-900 dark:bg-slate-900">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Structures could not be loaded
                </h2>
                <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">
                  {structuresError}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    loadProjectStructures(
                      activeProject.id,
                      activeProject.companyId,
                    ).catch((error) =>
                      console.error("Unable to initialize project structures:", error),
                    )
                  }
                  className="mt-4 rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700"
                >
                  Retry
                </button>
              </div>
            ) : activeProject &&
              (structuresProjectId !== activeProject.id ||
                structuresLoading ||
                !activeStructureId) ? (
              <PageLoadingFallback />
            ) : (
              <div
                key={`${activeProject?.id || "project"}:${activeStructureId || "none"}`}
                className="flex min-w-0 flex-1 flex-col"
              >
                <Suspense fallback={<PageLoadingFallback />}>
                  <Outlet />
                </Suspense>
              </div>
            )}
          </div>
          {!isChatPage && <Footer variant="project" />}
        </main>
        {!isChatPage && <FloatingPlannerReminder />}
        {!isChatPage && <AICopilotDrawer />}
        {!isChatPage && <MobileBottomNav />}
      </div>
      {/* Onboarding Tour Overlay — hidden on mobile */}
      <div className="hidden md:block">
        <OnboardingTour />
      </div>
    </div>
  );
};
