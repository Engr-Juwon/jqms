import React, { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  Loader2,
  Printer,
  Search,
  X,
} from "lucide-react";
import {
  exportPrintableReportExcel,
  type PrintableExcelReportFormLayout,
  type PrintableReportSection,
} from "@/lib/printableExcelReport";
import { dbService } from "@/lib/db";
import { renderCompanyBrandCell } from "@/lib/companyHelper";
import { openPrintWindow } from "@/lib/pdfGenerators";
import type { InspectionTemplate, TemplateItem } from "@/types";
import { useAuthStore } from "@/stores/useAuthStore";
import { useProjectStore } from "@/stores/useProjectStore";

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });

const getTemplateTitle = (template: InspectionTemplate) =>
  template.name?.trim() || `${template.element} — ${template.stage}`;

const createBlankSections = (
  template: InspectionTemplate,
): PrintableReportSection[] => [
  {
    title: "1.0 Inspection Protocol Parameters & Location",
    pageName: "Inspection Report",
    fields: [
      { label: "STRUCTURAL ELEMENT:", path: "element" },
      {
        label: "STAGE / DISCIPLINE:",
        path: "stage",
        blankValue: `${template.stage} (${template.discipline})`,
      },
      { label: "LOCATION / LEVEL:", path: "location" },
      { label: "QUALITY SCORE:", path: "qualityScore" },
      { label: "GRID AXIS / ZONE:", path: "zone" },
      { label: "EXECUTING CONTRACTOR:", path: "contractor" },
      {
        label: "TEMPLATE ALIGNMENT:",
        path: "templateName",
        blankValue: getTemplateTitle(template),
      },
      { label: "QA/QC INSPECTOR:", path: "inspector" },
    ],
  },
  {
    title: `2.0 Technical Verification Checkpoints (${template.items.length} items | results to be completed)`,
    pageName: "Inspection Report",
    tables: [
      {
        title: `2.0 Technical Verification Checkpoints (${template.items.length} items | results to be completed)`,
        path: "checklist",
        defaultRows: template.items.map((item, index) =>
          getExcelChecklistRow(item, index, template),
        ),
        blankRows: 0,
        columns: [
          { key: "no", label: "#" },
          { key: "result", label: "RESULT" },
          { key: "category", label: "CATEGORY", semanticColor: "severity" },
          { key: "checkpoint", label: "CHECKPOINT PARAMETER & CRITERIA" },
          { key: "remarks", label: "ENGINEERING REMARKS" },
        ],
      },
    ],
  },
  {
    title: "4.0 Statutory Witness & Verification Sign-Off",
    pageName: "Inspection Report",
    tables: [
      {
        title: "4.0 Statutory Witness & Verification Sign-Off",
        path: "signatories",
        defaultRows: [
          { role: "QA/QC ENGINEER (QA/QC ENGINEER)", required: "REQUIRED", name: "", signature: "", date: "" },
          { role: "SITE ENGINEER (SITE / CONSTRUCTION ENGINEER)", required: "REQUIRED", name: "", signature: "", date: "" },
          { role: "RESIDENT CONSULTANT (CONSULTANT / RESIDENT ENGINEER)", required: "REQUIRED", name: "", signature: "", date: "" },
        ],
        blankRows: 0,
        columns: [
          { key: "role", label: "ROLE" },
          { key: "required", label: "REQUIREMENT" },
          { key: "name", label: "NAME" },
          { key: "signature", label: "SIGNATURE" },
          { key: "date", label: "DATE" },
        ],
      },
    ],
  },
];

const getExcelChecklistRow = (
  item: TemplateItem,
  index: number,
  template: InspectionTemplate,
) => ({
  no: index + 1,
  category: [
    item.category || item.discipline || template.element,
    item.critical ? "CRITICAL" : "",
    item.isHoldPoint ? "HOLD POINT" : "",
  ]
    .filter(Boolean)
    .join("\n"),
  checkpoint: `${item.label}${item.acceptanceCriteria ? `\nCriteria: ${item.acceptanceCriteria}` : ""}`,
  result: "",
  remarks: "",
});

const createBlankLayout = (
  template: InspectionTemplate,
): PrintableExcelReportFormLayout => ({
  subtitles: [
    "ISO 9001:2015 Clause 8.6 Monitoring & Measurement of Processes",
    `${getTemplateTitle(template)} | ${template.discipline} | ${template.stage}`,
  ],
  headerFields: [
    { label: "Doc Ref:", path: "inspectionNumber" },
    { label: "Date:", path: "inspectionDate" },
    { label: "Status:", path: "status" },
  ],
  footer: "CONFIDENTIAL & PROPRIETARY — INSPECTION REPORT",
  orientation: "portrait",
  fitToSinglePage: template.items.length <= 14,
});

const createPrintHtml = (
  template: InspectionTemplate,
  companyName: string,
  projectName: string,
  projectAddress: string,
  company: Parameters<typeof renderCompanyBrandCell>[0],
  project: Parameters<typeof renderCompanyBrandCell>[1],
) => {
  const checklistRows = template.items
    .map(
      (item: TemplateItem, index: number) => `
        <tr>
          <td class="number">${index + 1}</td>
          <td class="result"></td>
          <td class="category">
            <strong>${escapeHtml(item.category || item.discipline || template.element)}</strong>
            ${item.critical ? '<br/><span class="critical">CRITICAL</span>' : ""}
            ${item.isHoldPoint ? '<br/><span class="hold-point">HOLD POINT</span>' : ""}
          </td>
          <td>
            <div class="checkpoint">${escapeHtml(item.label)}</div>
            ${item.acceptanceCriteria ? `<div class="criteria">Criteria: ${escapeHtml(item.acceptanceCriteria)}</div>` : ""}
          </td>
          <td class="remarks"></td>
        </tr>
      `,
    )
    .join("");

  return `
    <table class="doc-header">
      <tr>
        <td class="brand-cell">${renderCompanyBrandCell(company, project)}</td>
        <td class="title-cell">
          <div class="report-title">FIELD INSPECTION &amp; VERIFICATION REPORT</div>
          <div class="project-title">PROJECT: ${escapeHtml(projectName)}</div>
          <div class="standard">${escapeHtml(projectAddress)}</div>
          <div class="standard">ISO 9001:2015 CLAUSE 8.6 MONITORING &amp; MEASUREMENT OF PROCESSES</div>
        </td>
        <td class="reference-cell">
          <div><strong>Doc Ref:</strong> <span class="blank-line"></span></div>
          <div><strong>Date:</strong> <span class="blank-line"></span></div>
          <div><strong>Status:</strong> <span class="status-blank"></span></div>
        </td>
      </tr>
    </table>
    <section>
      <h2>1.0 INSPECTION PROTOCOL PARAMETERS &amp; LOCATION</h2>
      <table class="parameters">
        <tbody>
          <tr><th>STRUCTURAL ELEMENT:</th><td></td><th>STAGE / DISCIPLINE:</th><td>${escapeHtml(`${template.stage} (${template.discipline})`)}</td></tr>
          <tr><th>LOCATION / LEVEL:</th><td></td><th>QUALITY SCORE:</th><td></td></tr>
          <tr><th>GRID AXIS / ZONE:</th><td></td><th>EXECUTING CONTRACTOR:</th><td></td></tr>
          <tr><th>TEMPLATE ALIGNMENT:</th><td>${escapeHtml(getTemplateTitle(template))}</td><th>QA/QC INSPECTOR:</th><td></td></tr>
        </tbody>
      </table>
    </section>
    <section>
      <h2>2.0 TECHNICAL VERIFICATION CHECKPOINTS (${template.items.length} ITEMS | RESULTS TO BE COMPLETED)</h2>
      <table class="checkpoints">
        <colgroup><col style="width:5%"><col style="width:12%"><col style="width:16%"><col style="width:47%"><col style="width:20%"></colgroup>
        <thead>
          <tr><th>#</th><th>RESULT</th><th>CATEGORY</th><th>CHECKPOINT PARAMETER &amp; CRITERIA</th><th>ENGINEERING REMARKS</th></tr>
        </thead>
        <tbody>${checklistRows}</tbody>
      </table>
    </section>
    <section class="signoff-section">
      <h2>4.0 STATUTORY WITNESS &amp; VERIFICATION SIGN-OFF</h2>
      <div class="signoffs">
        <div class="signoff-card">
          <div class="signoff-heading"><strong>QA/QC ENGINEER<br/>(QA/QC ENGINEER)</strong><span>REQUIRED</span></div>
          <div class="name-line">Name: <strong></strong></div>
          <div class="sign-line"><span>Sign: __________________</span><span>Date: ____/____/20__</span></div>
        </div>
        <div class="signoff-card">
          <div class="signoff-heading"><strong>SITE ENGINEER<br/>(SITE / CONSTRUCTION ENGINEER)</strong><span>REQUIRED</span></div>
          <div class="name-line">Name: <strong></strong></div>
          <div class="sign-line"><span>Sign: __________________</span><span>Date: ____/____/20__</span></div>
        </div>
        <div class="signoff-card">
          <div class="signoff-heading"><strong>RESIDENT CONSULTANT<br/>(CONSULTANT / RESIDENT ENGINEER)</strong><span>REQUIRED</span></div>
          <div class="name-line">Name: <strong></strong></div>
          <div class="sign-line"><span>Sign: __________________</span><span>Date: ____/____/20__</span></div>
        </div>
      </div>
    </section>
    <footer class="doc-footer">
      <span>CONFIDENTIAL &amp; PROPRIETARY — ${escapeHtml(companyName)}</span>
      <span>Inspection Ref: ____________________</span>
    </footer>
  `;
};

const printStyles = `
  @page { size: A4 portrait; margin: 0; }
  .page-container { width: 210mm; max-width: 210mm; min-height: 297mm; padding: 13mm 13.5mm 10mm; font-size: 8px; }
  .doc-header { width: 100%; border-collapse: collapse; border: 1.5px solid #0f172a; margin-bottom: 8px; }
  .doc-header td { border: 1px solid #cbd5e1; padding: 6px; vertical-align: middle; }
  .brand-cell { width: 22%; text-align: center; }
  .title-cell { width: 53%; text-align: center; }
  .report-title { font-size: 12px; font-weight: 800; letter-spacing: .6px; }
  .project-title { margin-top: 3px; color: #ea580c; font-size: 9px; font-weight: 800; }
  .standard { margin-top: 2px; color: #64748b; font-size: 7px; font-weight: 600; }
  .reference-cell { width: 25%; font-size: 7.5px; line-height: 1.8; }
  .blank-line { display: inline-block; min-width: 74px; border-bottom: 1px solid #64748b; }
  .status-blank { display: inline-block; width: 68px; height: 13px; border: 1px solid #cbd5e1; border-radius: 3px; vertical-align: middle; }
  section { margin: 0 0 7px; }
  h2 { margin: 0; padding: 5px 8px; border-left: 5px solid #ea580c; background: #0f172a; color: #fff; font-size: 8.5px; letter-spacing: .3px; }
  .parameters, .checkpoints { width: 100%; border-collapse: collapse; table-layout: fixed; }
  .parameters td, .parameters th, .checkpoints td, .checkpoints th { border: 1px solid #cbd5e1; padding: 4px 6px; vertical-align: middle; }
  .parameters th { width: 20%; background: #f1f5f9; color: #475569; text-align: left; font-size: 7px; }
  .parameters td { width: 30%; height: 23px; font-size: 7.5px; }
  .checkpoints { font-size: 7px; }
  .checkpoints th { background: #f1f5f9; color: #0f172a; text-align: center; font-size: 7px; }
  .checkpoints td { height: 27px; }
  .number { text-align: center; font-weight: 700; color: #64748b; }
  .result, .remarks { background: #fff; }
  .category { color: #334155; font-weight: 700; }
  .critical, .hold-point { display: inline-block; padding: 1px 4px; border-radius: 3px; background: #fee2e2; color: #b91c1c; font-size: 6px; font-weight: 800; }
  .hold-point { background: #ffedd5; color: #c2410c; }
  .checkpoint { color: #0f172a; font-weight: 700; }
  .criteria { margin-top: 2px; color: #64748b; font-size: 6.5px; }
  .signoffs { display: grid; grid-template-columns: repeat(3, 1fr); }
  .signoff-card { min-width: 0; border: 1px solid #cbd5e1; padding: 6px 7px; }
  .signoff-heading { min-height: 31px; display: flex; justify-content: space-between; gap: 4px; align-items: flex-start; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; color: #ea580c; font-size: 6.7px; }
  .signoff-heading span { flex: 0 0 auto; padding: 2px 4px; border-radius: 3px; background: #dcfce7; color: #15803d; font-size: 6px; font-weight: 800; }
  .name-line { height: 25px; padding-top: 5px; border-bottom: 1px dashed #cbd5e1; color: #475569; font-size: 7px; }
  .name-line strong { display: inline-block; width: 68%; }
  .sign-line { display: flex; justify-content: space-between; gap: 4px; padding-top: 5px; color: #64748b; font-size: 6.5px; white-space: nowrap; }
  .doc-footer { display: flex; justify-content: space-between; border-top: 1px solid #cbd5e1; margin-top: 6px; padding-top: 4px; color: #64748b; font-size: 7px; }
  @media print { section, .doc-header, .doc-footer { break-inside: avoid; } .checkpoints tr { break-inside: avoid; } }
`;

export const BlankInspectionSheetsPage: React.FC = () => {
  const { company, currentUser } = useAuthStore();
  const { activeProject } = useProjectStore();
  const companyId =
    currentUser?.companyId || company?.id || activeProject?.companyId || "";
  const [templates, setTemplates] = useState<InspectionTemplate[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [filterElement, setFilterElement] = useState("ALL");
  const [filterDiscipline, setFilterDiscipline] = useState("ALL");
  const [templateSearchQuery, setTemplateSearchQuery] = useState("");
  const [loadingTemplates, setLoadingTemplates] = useState(true);
  const [exporting, setExporting] = useState<"excel" | "pdf" | null>(null);

  useEffect(() => {
    let active = true;
    if (!companyId) {
      setTemplates([]);
      setLoadingTemplates(false);
      return () => {
        active = false;
      };
    }

    setLoadingTemplates(true);
    dbService
      .getInspectionTemplates(companyId)
      .then((items) => {
        if (!active) return;
        const available = items.filter(
          (item) =>
            item.isActive !== false &&
            Array.isArray(item.items) &&
            item.items.length > 0,
        );
        setTemplates(available);
        setSelectedTemplateId((current) =>
          available.some((item) => item.id === current)
            ? current
            : available[0]?.id || "",
        );
      })
      .catch((error: unknown) => {
        console.error("Failed to load inspection checklists:", error);
        if (active) {
          setTemplates([]);
          toast.error("Inspection checklists could not be loaded.");
        }
      })
      .finally(() => {
        if (active) setLoadingTemplates(false);
      });

    return () => {
      active = false;
    };
  }, [companyId]);

  const elementOptions = useMemo(
    () =>
      Array.from(
        new Set(
          templates
            .map((template) => template.element?.trim() || "")
            .filter(Boolean),
        ),
      ).sort((left, right) => left.localeCompare(right)),
    [templates],
  );
  const disciplineOptions = useMemo(
    () =>
      Array.from(
        new Set(templates.map((template) => template.discipline.trim()).filter(Boolean)),
      ).sort((left, right) => left.localeCompare(right)),
    [templates],
  );
  const filteredTemplates = useMemo(() => {
    const query = templateSearchQuery.trim().toLowerCase();
    return templates.filter((template) => {
      const matchesElement =
        filterElement === "ALL" ||
        template.element?.toLowerCase() === filterElement.toLowerCase();
      const matchesDiscipline =
        filterDiscipline === "ALL" ||
        template.discipline.toLowerCase() === filterDiscipline.toLowerCase();
      const searchableText = [
        getTemplateTitle(template),
        template.element || "",
        template.stage,
        template.discipline || "",
        ...template.items.flatMap((item) => [
          item.label,
          item.acceptanceCriteria || "",
          item.category || "",
        ]),
      ]
        .join(" ")
        .toLowerCase();
      return (
        matchesElement &&
        matchesDiscipline &&
        (!query || searchableText.includes(query))
      );
    });
  }, [templates, filterElement, filterDiscipline, templateSearchQuery]);

  const selectedTemplate = useMemo(
    () =>
      filteredTemplates.find((template) => template.id === selectedTemplateId),
    [filteredTemplates, selectedTemplateId],
  );

  useEffect(() => {
    if (filteredTemplates.some((template) => template.id === selectedTemplateId)) {
      return;
    }
    setSelectedTemplateId(filteredTemplates[0]?.id || "");
  }, [filteredTemplates, selectedTemplateId]);
  const projectName = activeProject?.name || "Project Name";
  const projectAddress = activeProject?.address || "Project Address";
  const companyName = company?.name || "Company Name";

  const handleExcelExport = async () => {
    if (!selectedTemplate) {
      toast.error("Select an inspection checklist first.");
      return;
    }
    setExporting("excel");
    try {
      const title = getTemplateTitle(selectedTemplate);
      await exportPrintableReportExcel({
        fileName: title,
        reportTitle: "Field Inspection & Verification Report",
        reportNumber: "BLANK FORM",
        companyName,
        projectName,
        projectCode: activeProject?.code,
        sections: createBlankSections(selectedTemplate),
        formLayout: createBlankLayout(selectedTemplate),
      });
      toast.success(`${title} blank inspection sheets exported to Excel.`);
    } catch (error) {
      console.error("Failed to export blank inspection sheets to Excel:", error);
      toast.error("Could not export blank inspection sheets to Excel.");
    } finally {
      setExporting(null);
    }
  };

  const handlePdfExport = () => {
    if (!selectedTemplate) {
      toast.error("Select an inspection checklist first.");
      return;
    }
    setExporting("pdf");
    try {
      openPrintWindow(
        getTemplateTitle(selectedTemplate),
        createPrintHtml(
          selectedTemplate,
          companyName,
          projectName,
          projectAddress,
          company || {},
          activeProject || {},
        ),
        printStyles,
      );
    } catch (error) {
      console.error("Failed to prepare blank inspection sheets for PDF:", error);
      toast.error("Could not prepare blank inspection sheets for printing.");
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-12">
      <header className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
          <FileSpreadsheet className="h-4 w-4" />
          <span>Reusable field forms</span>
        </div>
        <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white">
          Blank Inspection Reports
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600 dark:text-slate-300">
          Choose a predefined inspection checklist and export a blank report
          matching the standard Field Inspection &amp; Verification Report.
          Checkpoints and acceptance criteria are prefilled; report details,
          results, remarks, and sign-offs are left blank.
        </p>
        <section className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-950/60">
          <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-700">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Inspection Checklist Template Selection
            </h2>
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400" aria-live="polite">
              {filteredTemplates.length} Available Templates
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="blank-inspection-element"
                className="mb-1 block text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400"
              >
                Filter by Element
              </label>
              <select
                id="blank-inspection-element"
                value={filterElement}
                onChange={(event) => setFilterElement(event.target.value)}
                className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                <option value="ALL">All Elements ({elementOptions.length})</option>
                {elementOptions.map((element) => (
                  <option key={element} value={element}>
                    {element}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="blank-inspection-discipline"
                className="mb-1 block text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400"
              >
                Filter Discipline
              </label>
              <select
                id="blank-inspection-discipline"
                value={filterDiscipline}
                onChange={(event) => setFilterDiscipline(event.target.value)}
                className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                <option value="ALL">All Disciplines</option>
                {disciplineOptions.map((discipline) => (
                  <option key={discipline} value={discipline}>
                    {discipline}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="blank-inspection-search"
                className="mb-1 block text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400"
              >
                Search Checkpoint / Stage
              </label>
              <div className="relative">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                />
                <input
                  id="blank-inspection-search"
                  type="search"
                  value={templateSearchQuery}
                  onChange={(event) => setTemplateSearchQuery(event.target.value)}
                  placeholder="Search stage/item..."
                  aria-label="Search inspection templates by checkpoint or stage"
                  className="min-h-11 w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-10 text-sm text-slate-900 outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                {templateSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setTemplateSearchQuery("")}
                    aria-label="Clear template search"
                    className="absolute right-1 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
          <div className="mt-4">
            <label
              htmlFor="blank-inspection-template"
              className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300"
            >
              Selected Inspection Checklist Template
            </label>
            <select
              id="blank-inspection-template"
              value={selectedTemplateId}
              onChange={(event) => setSelectedTemplateId(event.target.value)}
              disabled={loadingTemplates || filteredTemplates.length === 0}
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              {filteredTemplates.length === 0 ? (
                <option value="">No matching templates</option>
              ) : (
                filteredTemplates.map((template) => (
                  <option key={template.id} value={template.id}>
                    {getTemplateTitle(template)} — {template.discipline} (
                    {template.items.length} checks)
                  </option>
                ))
              )}
            </select>
            {loadingTemplates && (
              <span className="mt-2 inline-flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Loading inspection lists...
              </span>
            )}
            {!loadingTemplates && templates.length === 0 && (
              <span className="mt-2 block text-xs text-amber-700 dark:text-amber-300">
                No active inspection checklists with items are available.
              </span>
            )}
            {!loadingTemplates && templates.length > 0 && filteredTemplates.length === 0 && (
              <span className="mt-2 block text-xs text-slate-500 dark:text-slate-400">
                No templates match these filters. Adjust the element, discipline, or search.
              </span>
            )}
          </div>
        </section>
        {selectedTemplate && (
          <section className="mt-5 max-w-3xl rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-950/60">
            <div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Checklist preview
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {selectedTemplate.items.length} checkpoints · {selectedTemplate.stage}
                </p>
              </div>
            </div>
            <ul className="mt-3 max-h-80 divide-y divide-slate-200 overflow-y-auto rounded-lg border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-700 dark:bg-slate-900">
              {selectedTemplate.items.map((item, index) => (
                <li
                  key={item.id || `${item.label}-${index}`}
                  className="flex gap-3 px-3 py-3"
                >
                  <span className="w-7 shrink-0 pt-0.5 text-right text-xs font-bold text-slate-400">
                    {index + 1}.
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                      {item.label}
                    </p>
                    {item.acceptanceCriteria && (
                      <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                        Criteria: {item.acceptanceCriteria}
                      </p>
                    )}
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {(item.category || item.discipline) && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {item.category || item.discipline}
                        </span>
                      )}
                      {item.critical && (
                        <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700 dark:bg-red-950 dark:text-red-300">
                          Critical
                        </span>
                      )}
                      {item.isHoldPoint && (
                        <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-bold text-orange-700 dark:bg-orange-950 dark:text-orange-300">
                          Hold point
                        </span>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Template filters only narrow the choices above. Excel and PDF exports
              include every checkpoint in the selected checklist.
            </p>
          </section>
        )}
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExcelExport}
            disabled={!selectedTemplate || loadingTemplates || exporting !== null}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {exporting === "excel" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            Export Excel
          </button>
          <button
            type="button"
            onClick={handlePdfExport}
            disabled={!selectedTemplate || loadingTemplates || exporting !== null}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {exporting === "pdf" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Printer className="h-4 w-4" />
            )}
            Print / Save as PDF
          </button>
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <ClipboardCheck className="h-4 w-4" />
            Includes protocol details, checklist criteria, and three required sign-offs
          </span>
        </div>
      </header>
    </div>
  );
};

export default BlankInspectionSheetsPage;
