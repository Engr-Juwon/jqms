import React, { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
  Calendar,
  FileSpreadsheet,
  FileText,
  Loader2,
  Plus,
  Printer,
  Trash2,
  UserRound,
} from "lucide-react";
import { ModuleTabNav } from "@/components/common/ModuleTabNav";
import {
  exportSiteCommentsReportExcel,
  exportPrintableReportExcel,
  PrintableExcelReportFormLayout,
  PrintableReportField,
  PrintableReportSignatory,
  PrintableReportSection,
} from "@/lib/printableExcelReport";
import { dbService } from "@/lib/db";
import { createDefaultPermitChecklist } from "@/lib/permitChecklist";
import { useCompany } from "@/lib/companyHelper";
import { useAuthStore } from "@/stores/useAuthStore";
import { useProjectStore } from "@/stores/useProjectStore";

type ExportMode = "saved" | "blank";

interface ReportTemplateDefinition {
  id: string;
  title: string;
  numberPath: string;
  titlePath: string;
  sections: PrintableReportSection[];
  formLayout?: PrintableExcelReportFormLayout;
  load: (projectId: string, companyId: string) => Promise<object[]>;
}

const readValue = (record: unknown, path: string): unknown =>
  path.split(".").reduce<unknown>((current, key) => {
    if (!current || typeof current !== "object" || Array.isArray(current)) {
      return undefined;
    }
    return Object.entries(current).find(([entryKey]) => entryKey === key)?.[1];
  }, record);

const fields = (...items: Array<[string, string]>): PrintableReportField[] =>
  items.map(([label, path]) => ({ label, path }));

const formField = (
  label: string,
  path: string,
  extras: Partial<PrintableReportField> = {},
): PrintableReportField => ({ label, path, ...extras });

const firstValue = (record: object | undefined, ...paths: string[]) => {
  for (const path of paths) {
    const value = readValue(record, path);
    if (value !== undefined && value !== null && value !== "") return value;
  }
  return undefined;
};

const reportDate = (value: unknown) => {
  if (value === undefined || value === null || value === "") return "";
  const date =
    value instanceof Date
      ? value
      : new Date(value as string | number);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
};

const reportDateTime = (value: unknown) => {
  if (value === undefined || value === null || value === "") return "";
  const date = value instanceof Date ? value : new Date(value as string | number);
  if (Number.isNaN(date.getTime())) return String(value);
  return `${reportDate(date)} ${new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date)}`;
};

const SIGNATORY_ROLE_PRESETS: Record<string, string[]> = {
  weekly: ["Prepared By", "Reviewed By", "Approved By"],
  "site-observation": [
    "INSPECTED BY (QA/QC LEAD)",
    "ACKNOWLEDGED BY (SITE ENGINEER / CONSTRUCTION MANAGER)",
  ],
  ncr: ["Raised By", "Reviewed By", "Approved By"],
  "site-instruction": ["Issued By", "QA/QC Manager", "Project Manager"],
  inspection: ["Inspected By", "Site Engineer", "Consultant"],
  mar: ["Prepared By", "Checked By", "Approved By"],
  mir: ["Inspected By", "QA/QC Lead", "Consultant"],
  rfi: ["Requested By", "Responded By", "Approved By"],
  itp: ["Prepared By", "Reviewed By", "Approved By"],
  concrete: ["Tested By", "Verified By", "QA/QC Approval"],
  "daily-log": ["Prepared By", "Site Engineer", "QA/QC"],
  ptp: ["Prepared By", "Site Engineer", "QA/QC Approval"],
  steel: ["Prepared By", "Checked By", "Approved By"],
  "bar-cutting": ["Prepared By", "Checked By", "Approved By"],
  delivery: ["Received By", "Inspected By", "Approved By"],
  "punch-list": ["Raised By", "Assigned To", "Verified By"],
  toc: ["Prepared By", "Checked By", "Approved By"],
};

const getSignatoryAssignments = (value: unknown): PrintableReportSignatory[] =>
  Array.isArray(value)
    ? value
        .filter(
          (item): item is Record<string, unknown> =>
            Boolean(item) && typeof item === "object" && !Array.isArray(item),
        )
        .map((item) => ({
          role: String(item.role || ""),
          name: String(item.name || ""),
        }))
        .filter((item) => item.role.trim())
    : [];

const REPORT_TEMPLATES: ReportTemplateDefinition[] = [
  {
    id: "weekly",
    title: "Weekly QA/QC Report",
    numberPath: "reportNumber",
    titlePath: "title",
    load: (projectId, companyId) =>
      dbService.getWeeklyReports(projectId, companyId),
    sections: [
      {
        title: "Report Details",
        fields: fields(
          ["Report Number", "reportNumber"],
          ["Title", "title"],
          ["Week Start", "weekStart"],
          ["Week End", "weekEnd"],
          ["Reporting Level", "selectedLevel"],
          ["Status", "status"],
          ["Prepared By", "preparedByName"],
          ["Approved By", "approvedByName"],
        ),
      },
      {
        title: "Executive Summary",
        fields: fields(
          ["Executive Summary", "executiveSummary"],
          ["Highlights", "highlights"],
          ["Concerns", "concerns"],
          ["Next Week Plan", "nextWeekPlan"],
        ),
      },
      {
        title: "Performance Metrics",
        fields: fields(
          ["Inspections Conducted", "metrics.inspectionsConducted"],
          ["Inspection Pass Rate", "metrics.inspectionPassRate"],
          ["Open NCRs", "metrics.openNcrs"],
          ["Closed NCRs This Week", "metrics.closedNcrsThisWeek"],
          ["Cube Tests Executed", "metrics.cubeTestsExecuted"],
          ["Cube Test Compliance", "metrics.cubeTestComplianceRate"],
          ["Concrete Poured (m³)", "metrics.totalConcretePouredM3"],
        ),
        tables: [
          {
            title: "Weekly Findings",
            path: "topObservations",
            columns: [
              { key: "title", label: "Finding" },
              { key: "trade", label: "Trade" },
              { key: "severity", label: "Severity" },
              { key: "status", label: "Status" },
            ],
          },
          {
            title: "Weekly Cube Tests",
            path: "cubeTests",
            columns: [
              { key: "sampleId", label: "Sample ID" },
              { key: "elementName", label: "Element" },
              { key: "concreteGrade", label: "Concrete Grade" },
              { key: "status", label: "Status" },
            ],
          },
        ],
      },
    ],
  },
  {
    id: "site-observation",
    title: "Site Comments & Field Observations Report",
    numberPath: "reportNumber",
    titlePath: "title",
    load: (projectId, companyId) =>
      dbService.getSiteComments(projectId, companyId),
    sections: [
      {
        title: "Report Information",
        fields: fields(
          ["Report Number", "reportNumber"],
          ["Title", "title"],
          ["Date", "date"],
          ["Inspector", "inspectorName"],
          ["Inspector Role", "inspectorRole"],
          ["Location", "location"],
          ["Status", "status"],
        ),
      },
      {
        title: "Observations",
        tables: [
          {
            title: "Observation Details",
            path: "observations",
            columns: [
              { key: "description", label: "Observation" },
              { key: "severity", label: "Severity" },
              { key: "status", label: "Status" },
              { key: "tradeName", label: "Trade" },
              { key: "directive", label: "Required Action" },
              { key: "assignedTo", label: "Assigned To" },
              { key: "dueDate", label: "Due Date" },
            ],
          },
        ],
      },
    ],
  },
  {
    id: "ncr",
    title: "Non-Conformance Report (NCR)",
    numberPath: "ncrNumber",
    titlePath: "title",
    load: (projectId, companyId) => dbService.getNCRs(projectId, companyId),
    formLayout: {
      subtitles: ["ISO 9001:2015 CLAUSE 8.7 & 10.2 QUALITY MANAGEMENT SYSTEM"],
      headerFields: [
        { label: "Doc Ref", path: "ncrNumber" },
        { label: "Rev No", path: "revisionNo", blankValue: "00" },
        formField("Date", "dateFound", {
          getValue: (record) =>
            reportDate(firstValue(record, "dateFound", "createdAt")),
        }),
        formField("Status", "status", {
          getValue: (record) => firstValue(record, "finalStatus", "status"),
          semanticColor: "status",
        }),
      ],
      footer: "CONFIDENTIAL & PROPRIETARY — COLLECTION DEVELOPMENTS LTD",
    },
    sections: [
      {
        title: "Project & Non-Conformance Particulars",
        showTitle: false,
        fields: [
          formField("Main Contractor", "contractorName", {
            getValue: (record) =>
              firstValue(record, "contractorName", "companyName"),
          }),
          formField("Date Issued", "dateFound", {
            getValue: (record) =>
              reportDate(firstValue(record, "dateFound", "createdAt")),
          }),
          { label: "Structure / Element", path: "elementName" },
          formField("Target Closure", "deadline", {
            getValue: (record) =>
              reportDate(firstValue(record, "deadline", "targetResolutionDate")),
          }),
          formField("Location / Level", "locationLevel", {
            getValue: (record) =>
              firstValue(record, "locationLevel", "location", "levelName"),
          }),
          formField("Assigned To", "assignedTo", {
            getValue: (record) =>
              firstValue(record, "assignedTo", "assignedToName", "tradeName"),
          }),
          formField("Grid Line / Axis", "gridLine", {
            getValue: (record) => firstValue(record, "gridLine", "gridAxis"),
          }),
          { label: "Specification Ref", path: "specReference" },
          { label: "Drawing Ref No", path: "drawingNumber" },
        ],
      },
      {
        title: "1.0 Description of Non-Conformance",
        tables: [
          {
            title: "Observed Defect / Non-Compliance Details",
            path: "descriptionItems",
            columns: [
              { key: "number", label: "#" },
              { key: "description", label: "Observed Defect / Non-Compliance Details" },
            ],
            blankRows: 4,
            getRows: (record) => {
              const items = readValue(record, "descriptionItems");
              if (Array.isArray(items) && items.length) {
                return items.map((description, index) => ({
                  number: index + 1,
                  description,
                }));
              }
              const description = readValue(record, "description");
              return description
                ? [{ number: 1, description }]
                : [];
            },
          },
        ],
        fields: [
          formField("Originator / Inspector", "reportedBy", {
            getValue: (record) =>
              firstValue(record, "reportedBy", "raisedBy.name", "raisedByName"),
          }),
          formField("Assigned Action Owner", "assignedToName", {
            getValue: (record) =>
              firstValue(record, "assignedToName", "assignedTo", "tradeName"),
          }),
        ],
      },
      {
        title: "2.0 Disposition & Root Cause Assessment",
        fields: [
          formField("Disposition Strategy", "dispositionType", {
            fullWidth: true,
            blankValue: "☐ Rework    ☐ Repair    ☐ Use As-Is    ☐ Reject / Scrap",
            getValue: (record) => {
              const selected = String(
                firstValue(record, "dispositionType", "dispositionStrategy") || "",
              ).toLowerCase();
              return ["Rework", "Repair", "Use As-Is", "Reject / Scrap"]
                .map((option) => {
                  const checked = selected.includes(option.toLowerCase().split(" /")[0]);
                  return `${checked ? "☒" : "☐"} ${option}`;
                })
                .join("    ");
            },
          }),
          formField("Root Cause Category", "rootCauseType", {
            fullWidth: true,
            blankValue:
              "☐ Workmanship    ☐ Material Defect    ☐ Drawing / Design Error    ☐ Other",
            getValue: (record) => {
              const selected = String(readValue(record, "rootCauseType") || "").toLowerCase();
              return ["Workmanship", "Material Defect", "Drawing / Design Error", "Other"]
                .map((option) => {
                  const checked =
                    selected === option.toLowerCase() ||
                    (option === "Drawing / Design Error" && selected.includes("drawing"));
                  return `${checked ? "☒" : "☐"} ${option}`;
                })
                .join("    ");
            },
          }),
          formField("Root Cause Analysis", "rootCauseDetails", {
            fullWidth: true,
            getValue: (record) =>
              firstValue(record, "rootCauseDetails", "rootCause", "rootCauseOtherText"),
          }),
        ],
      },
      {
        title: "3.0 Corrective & Preventive Action Plan",
        fields: [
          formField("Corrective Action Required", "correctiveActions", {
            fullWidth: true,
            blankValue: "1. ",
            getValue: (record) => {
              const actions = readValue(record, "correctiveActions");
              if (Array.isArray(actions) && actions.length) {
                return actions
                  .map((action, index) => {
                    const text = readValue(action, "actionText");
                    return `${index + 1}. ${String(text || "")}`;
                  })
                  .join("\n");
              }
              return firstValue(record, "correctiveAction", "correctiveDirective");
            },
          }),
          formField("Preventive Action", "preventiveAction", {
            fullWidth: true,
            getValue: (record) =>
              firstValue(record, "preventiveAction", "preventiveDirective"),
          }),
        ],
      },
      {
        title: "4.0 Re-Inspection & Close-Out Verification",
        tables: [
          {
            title: "",
            path: "verification",
            columns: [
              { key: "check", label: "Verification Check" },
              { key: "result", label: "Result / Remarks" },
            ],
            defaultRows: [
              { check: "Physical Area Re-Inspected", result: "" },
              { check: "Fix Conforms to Specs", result: "" },
              { check: "Photo Evidence Logged", result: "" },
            ],
            getRows: (record) => {
              const verification = readValue(record, "verification");
              const photos = readValue(record, "photos");
              const photoCount = Array.isArray(photos) ? photos.length : 0;
              const status = readValue(record, "finalStatus");
              return [
                {
                  check: "Physical Area Re-Inspected",
                  result:
                    firstValue(record, "verificationRemarks.reInspected") ||
                    (readValue(verification, "reInspected")
                      ? "Verified"
                      : status === "CLOSED"
                        ? "Physical site inspection completed"
                        : "Pending Site Verification"),
                },
                {
                  check: "Fix Conforms to Specs",
                  result:
                    firstValue(record, "verificationRemarks.fixSatisfiesSpec") ||
                    (readValue(verification, "fixSatisfiesSpec")
                      ? "Verified"
                      : status === "CLOSED"
                        ? "Rectification satisfies project specifications"
                        : "Pending Final Approval"),
                },
                {
                  check: "Photo Evidence Logged",
                  result: `${photoCount} Image(s) Attached in Appendix`,
                },
              ];
            },
          },
        ],
      },
      {
        title: "5.0 Photographic Evidence Appendix",
        pageName: "NCR Appendix",
        tables: [
          {
            title: "Defect Evidence",
            path: "photos",
            columns: [
              { key: "number", label: "Photo #" },
              { key: "category", label: "Evidence Type" },
              { key: "caption", label: "Caption" },
              { key: "reference", label: "Image Reference" },
            ],
            imageColumnKey: "reference",
            imageRowHeight: 125,
            blankRows: 3,
            defaultRows: [
              { number: 1, category: "DEFECT EVIDENCE", caption: "", reference: "Attach photo here" },
              { number: 2, category: "DEFECT EVIDENCE", caption: "", reference: "Attach photo here" },
              { number: 3, category: "DEFECT EVIDENCE", caption: "", reference: "Attach photo here" },
            ],
            getRows: (record) => {
              if (!record) return [];
              const photoRecords = [
                ...((readValue(record, "beforePhotos") as unknown[]) || []),
                ...((readValue(record, "afterPhotos") as unknown[]) || []),
              ];
              const photoUrls = readValue(record, "photos");
              if (photoRecords.length) {
                return photoRecords.map((photo, index) => ({
                  number: index + 1,
                  category:
                    index < ((readValue(record, "beforePhotos") as unknown[]) || []).length
                      ? "DEFECT EVIDENCE"
                      : "RECTIFICATION EVIDENCE",
                  caption: readValue(photo, "caption") || "",
                  reference: readValue(photo, "url") || "",
                }));
              }
              return Array.isArray(photoUrls)
                ? photoUrls.map((reference, index) => ({
                    number: index + 1,
                    category: "DEFECT EVIDENCE",
                    caption: "",
                    reference,
                  }))
                : [];
            },
          },
        ],
      },
      {
        title: "6.0 Workflow Lifecycle & Audit Trail",
        pageName: "NCR Appendix",
        tables: [
          {
            title: "",
            path: "statusHistory",
            columns: [
              { key: "status", label: "Stage / Status" },
              { key: "actionBy", label: "Action By" },
              { key: "date", label: "Date & Time" },
              { key: "notes", label: "Remarks / Audit Notes" },
            ],
            blankRows: 3,
            emptyMessage: "No prior workflow transition history recorded.",
            getRows: (record) => {
              const history = readValue(record, "statusHistory");
              if (!Array.isArray(history)) return [];
              return history.map((entry) => ({
                status: readValue(entry, "status") || readValue(entry, "to") || "OPEN",
                actionBy:
                  readValue(entry, "userName") ||
                  readValue(entry, "updatedByName") ||
                  "System / QA Team",
                date: reportDateTime(readValue(entry, "timestamp")),
                notes: readValue(entry, "comment") || "Status updated",
              }));
            },
          },
        ],
      },
      {
        title: "7.0 Sign-Off & Authorizations",
        pageName: "NCR Appendix",
        tables: [
          {
            title: "",
            path: "closureSignOff",
            columns: [
              { key: "role", label: "Authorization" },
              { key: "name", label: "Name" },
              { key: "sign", label: "Sign" },
              { key: "date", label: "Date" },
            ],
            defaultRows: [
              { role: "QA/QC Engineer / Inspector", name: "", sign: "________________", date: "" },
              { role: "Site / Construction Manager", name: "", sign: "________________", date: "____/____/20__" },
              { role: "Resident Engineer / Consultant", name: "", sign: "________________", date: "____/____/20__" },
            ],
            getRows: (record) => {
              const signoff = readValue(record, "closureSignOff");
              return [
                {
                  role: "QA/QC Engineer / Inspector",
                  name:
                    firstValue(record, "qaqcEngineerName", "raisedBy.name") ||
                    readValue(signoff, "closedByName") ||
                    "",
                  sign: "________________",
                  date: reportDate(readValue(signoff, "closedAt") || readValue(record, "signDate")),
                },
                { role: "Site / Construction Manager", name: "", sign: "________________", date: "____/____/20__" },
                { role: "Resident Engineer / Consultant", name: "", sign: "________________", date: "____/____/20__" },
              ];
            },
          },
        ],
      },
    ],
  },
  {
    id: "site-instruction",
    title: "Internal Site Instruction",
    numberPath: "instructionNumber",
    titlePath: "subject",
    load: (projectId, companyId) =>
      dbService.getSiteInstructions(projectId, companyId),
    formLayout: {
      subtitles: ["INTERNAL QUALITY CONTROL & REMEDIATION DIRECTIVE"],
      titleColor: (record) => {
        const severity = String(readValue(record, "severity") || "").toUpperCase();
        if (severity === "STOP_WORK" || severity === "CRITICAL") return "FFDC2626";
        if (severity === "HIGH") return "FFEA580C";
        return "FF2563EB";
      },
      headerFields: [
        { label: "Doc Ref", path: "instructionNumber" },
        formField("Issue Date", "createdAt", {
          getValue: (record) =>
            reportDate(
              firstValue(record, "signedBy.signedAt", "createdAt"),
            ),
        }),
        formField("Target Rectification", "complianceDeadline", {
          getValue: (record) => reportDate(readValue(record, "complianceDeadline")),
          semanticColor: "deadline",
        }),
        {
          label: "Status",
          path: "status",
          semanticColor: "info",
        },
      ],
      footer: "INTERNAL QUALITY DIRECTIVE — COLLECTION DEVELOPMENTS LTD",
      fitToSinglePage: true,
    },
    sections: [
      {
        title: "Notice Category & Action Deadline",
        showTitle: false,
        fields: [
          formField("Notice Category", "severity", {
            blankValue: "CRITICAL INTERNAL QUALITY DIRECTIVE",
            semanticColor: "severity",
            getValue: (record) => {
              const severity = readValue(record, "severity");
              if (severity === "STOP_WORK") return "INTERNAL WORK HOLD DIRECTIVE";
              if (severity === "CRITICAL") return "CRITICAL INTERNAL QUALITY DIRECTIVE";
              if (severity === "HIGH") return "HIGH PRIORITY RECTIFICATION NOTICE";
              return "STANDARD QUALITY DIRECTIVE";
            },
          }),
          formField("Action Required By", "complianceDeadline", {
            getValue: (record) => reportDate(readValue(record, "complianceDeadline")),
            semanticColor: "deadline",
          }),
        ],
      },
      {
        title: "1.0 Internal Administrative & Project Particulars",
        fields: [
          { label: "Issuing Division", path: "issuingDepartment" },
          formField("Action Assigned To", "recipientName", {
            getValue: (record) => {
              const name = readValue(record, "recipientName");
              const role = readValue(record, "recipientRole");
              return name ? `${name}${role ? ` (${role})` : ""}` : "";
            },
          }),
          formField("Location / Level", "location", {
            getValue: (record) =>
              firstValue(record, "location", "levelName"),
          }),
          formField("Structural Element", "elementName", {
            getValue: (record) =>
              readValue(record, "elementName") ||
              "Refer to detailed defect description",
          }),
          formField("Quality / Spec Std", "specReference", {
            getValue: (record) =>
              readValue(record, "specReference") ||
              "Internal Quality Standards / Project Technical Specs",
          }),
          formField("Drawing Ref", "drawingNumber", {
            getValue: (record) =>
              readValue(record, "drawingNumber") ||
              "Approved Construction Drawings",
          }),
        ],
      },
      {
        title: "2.0 Cross-Reference to Internal NCR",
        fields: [
          { label: "Linked NCR Ref", path: "ncrNumber" },
          formField("Original Target Date", "ncrDeadline", {
            getValue: (record) => reportDate(readValue(record, "ncrDeadline")),
          }),
          formField("Overdue Status", "ncrDaysOverdue", {
            getValue: (record) => {
              const days = readValue(record, "ncrDaysOverdue");
              return days
                ? `UNRESOLVED QUALITY DEFECT (${days} DAYS OVERDUE)`
                : "UNRESOLVED QUALITY DEFECT";
            },
          }),
          { label: "Severity Level", path: "ncrSeverity" },
          formField("Defect Summary", "ncrTitle", {
            fullWidth: true,
            getValue: (record) =>
              firstValue(record, "ncrTitle", "issueSummary"),
          }),
        ],
      },
      {
        title: "3.0 Technical Directive & Rectification Scope",
        fields: [
          formField("Directive Subject", "subject", {
            fullWidth: true,
            getValue: (record) => firstValue(record, "subject", "title"),
          }),
          formField("Defect / Quality Observation", "issueSummary", {
            fullWidth: true,
          }),
          formField("Required Action & Specification", "instructionText", {
            fullWidth: true,
          }),
          formField("Notice of Escalation", "remarks", {
            fullWidth: true,
            blankValue:
              "Failure to complete physical rectification within the specified timeline will result in immediate escalation to executive management for intervention and administrative action.",
            getValue: (record) =>
              readValue(record, "remarks") ||
              "Failure to complete physical rectification within the specified timeline will result in immediate escalation to executive management for intervention and administrative action.",
          }),
        ],
      },
      {
        title: "4.0 Corrective Actions & Deadlines",
        tables: [
          {
            title: "",
            path: "mandatoryActions",
            columns: [
              { key: "number", label: "Item" },
              { key: "action", label: "Action Required" },
              { key: "targetDate", label: "Target Date" },
            ],
            defaultRows: [
              { number: "1.0", action: "", targetDate: "" },
              { number: "2.0", action: "", targetDate: "" },
              { number: "3.0", action: "", targetDate: "" },
            ],
            getRows: (record) => {
              const actions = readValue(record, "mandatoryActions");
              if (!Array.isArray(actions)) return [];
              const targetDate = reportDate(
                readValue(record, "complianceDeadline"),
              );
              return actions.map((action, index) => ({
                number: `${index + 1}.0`,
                action,
                targetDate,
              }));
            },
          },
        ],
      },
      {
        title: "5.0 Internal Quality Governance",
        fields: [
          formField("Governance Standard", "contractualClause", {
            fullWidth: true,
            blankValue:
              "ISO 9001:2015 Clause 8.7 (Nonconforming Outputs), Clause 10.2 (Corrective Action), and Contract Remedial Clauses",
          }),
          formField("Management Escalation", "remarks", {
            fullWidth: true,
            blankValue:
              "Unresolved directives will be escalated to Executive Project Management for review during internal quality audits.",
            getValue: (record) =>
              readValue(record, "remarks") ||
              "Unresolved directives will be escalated to Executive Project Management for review during internal quality audits.",
          }),
        ],
      },
      {
        title: "6.0 Authorized QA/QC Issuance",
        fields: [
          formField("Full Name", "signedBy.name", {
            getValue: (record) =>
              String(readValue(record, "signedBy.name") || "").toUpperCase(),
          }),
          formField("Designation", "signedBy.designation", {
            getValue: (record) =>
              firstValue(
                record,
                "signedBy.designation",
                "signedBy.role",
              ),
          }),
          formField("Issuance Declaration", "signedBy.declaration", {
            fullWidth: true,
          }),
          formField("Digital Signature", "signedBy.name", {
            getValue: (record) =>
              firstValue(
                record,
                "signedBy.digitalSignatureStamp",
                "signedBy.name",
              ),
            blankValue: "____________________________",
          }),
          formField("Digital Signature ID", "signedBy.digitalSignatureStamp", {
            getValue: (record) =>
              readValue(record, "signedBy.digitalSignatureStamp") ||
              `JQMS-SI-${String(readValue(record, "id") || "").slice(0, 8).toUpperCase()}`,
          }),
        ],
      },
    ],
  },
  {
    id: "inspection",
    title: "Inspection Request (IR/WIR)",
    numberPath: "inspectionNumber",
    titlePath: "templateName",
    load: (projectId, companyId) =>
      dbService.getInspections(projectId, companyId),
    sections: [
      {
        title: "Inspection Details",
        fields: fields(
          ["Inspection Number", "inspectionNumber"],
          ["Inspection Type", "templateName"],
          ["Stage", "stage"],
          ["Element", "elementName"],
          ["Location", "location"],
          ["Scheduled Date", "scheduledDate"],
          ["Inspection Date", "createdAt"],
          ["Inspector", "inspector.name"],
          ["Status", "status"],
          ["Result", "result"],
          ["Score", "score"],
          ["Remarks", "remarks"],
        ),
        tables: [
          {
            title: "Inspection Checklist",
            path: "items",
            columns: [
              { key: "description", label: "Inspection Item" },
              { key: "result", label: "Result" },
              { key: "remarks", label: "Remarks" },
              { key: "required", label: "Required" },
            ],
          },
        ],
      },
    ],
  },
  {
    id: "mar",
    title: "Material Approval Request (MAR)",
    numberPath: "marNumber",
    titlePath: "title",
    load: (projectId, companyId) => dbService.getMARs(projectId, companyId),
    sections: [
      {
        title: "Submittal Information",
        fields: fields(
          ["MAR Number", "marNumber"],
          ["Title", "title"],
          ["Category", "category"],
          ["Supplier / Vendor", "supplierVendor"],
          ["Manufacturer", "manufacturer"],
          ["Material Description", "description"],
          ["Specification Reference", "specificationReference"],
          ["Revision", "revision"],
          ["Submission Date", "submittedAt"],
          ["Status", "status"],
          ["Review Code", "reviewCode"],
          ["Reviewer Comments", "reviewerComments"],
        ),
      },
    ],
  },
  {
    id: "mir",
    title: "Material Inspection Report (MIR)",
    numberPath: "mirNumber",
    titlePath: "title",
    load: (projectId, companyId) => dbService.getMIRs(projectId, companyId),
    formLayout: {
      subtitles: [
        "ISO 9001:2015 CLAUSE 8.4 — RECEIVING INSPECTION & VERIFICATION",
      ],
      headerFields: [
        { label: "MIR No", path: "mirNumber" },
        { label: "Discipline", path: "discipline" },
        formField("Inspection Date", "inspectionDate", {
          getValue: (record) => reportDate(readValue(record, "inspectionDate")),
        }),
        { label: "Status", path: "status", semanticColor: "status" },
      ],
      footer:
        "CONFIDENTIAL & STATUTORY QUALITY RECORD — ISO 9001:2015 CLAUSE 8.4",
    },
    sections: [
      {
        title: "1.0 Material Shipment & Submittal Traceability",
        fields: [
          { label: "Material Title", path: "title" },
          formField("Approved MAR Ref", "marNumber", {
            blankValue: "— (Direct Site Receiving)",
          }),
          { label: "Supplier / Vendor", path: "supplierVendor" },
          { label: "Manufacturer", path: "manufacturer" },
          formField("Delivery Date", "deliveryDate", {
            getValue: (record) => reportDate(readValue(record, "deliveryDate")),
          }),
          { label: "Gate Ticket / Waybill", path: "deliveryNumber" },
          { label: "Purchase Order (PO)", path: "poNumber" },
          formField("Laydown / Storage", "storageLocation", {
            blankValue: "On-Site Storage / Laydown Area",
          }),
          formField("Current Disposition", "disposition", {
            fullWidth: true,
            semanticColor: "status",
            getValue: (record) => {
              const disposition = String(
                firstValue(record, "disposition", "status") || "",
              );
              if (disposition === "REJECTED") {
                return "REJECTED / NON-COMPLIANT";
              }
              if (disposition === "ACCEPTED") return "ACCEPTED / APPROVED";
              if (disposition === "ACCEPTED_AS_NOTED") {
                return "ACCEPTED AS NOTED";
              }
              if (disposition === "HOLD_FOR_TESTING") {
                return "HOLD FOR LAB TESTING";
              }
              return disposition;
            },
          }),
        ],
      },
      {
        title: "2.0 Physical & Statutory Compliance Checkpoints",
        fields: [
          formField("Packaging / Physical Condition", "packagingCondition", {
            semanticColor: "result-text",
            getValue: (record) => {
              const condition = readValue(record, "packagingCondition");
              if (condition === "DAMAGED") return "DAMAGED";
              if (condition === "COMPROMISED") return "COMPROMISED";
              return "SATISFACTORY / SOUND";
            },
          }),
          formField("Mill Test Certificate (MTC)", "millCertificateProvided", {
            semanticColor: "result-text",
            getValue: (record) =>
              readValue(record, "millCertificateProvided")
                ? "PROVIDED & VERIFIED"
                : "MISSING / PENDING",
          }),
          formField("Dimensional / Visual Check", "physicalDimensionsCheck", {
            semanticColor: "result-text",
            getValue: (record) => {
              const result = readValue(record, "physicalDimensionsCheck");
              if (result === "PASS") return "PASS / CONFORMING";
              if (result === "FAIL") return "FAIL / NON-CONFORMING";
              return "NOT APPLICABLE";
            },
          }),
          formField("Laboratory Sampling", "samplingRequired", {
            getValue: (record) =>
              readValue(record, "samplingRequired")
                ? `REQUIRED (Sample Tag: ${readValue(record, "sampleTagNumber") || "Assigned"})`
                : "NO SAMPLING REQUIRED",
          }),
        ],
      },
      {
        title: "3.0 Delivered Items Inspection Breakdown",
        tables: [
          {
            title: "",
            path: "items",
            columns: [
              { key: "number", label: "#" },
              { key: "description", label: "Item Description" },
              { key: "specificationRef", label: "Spec Ref" },
              { key: "quantityDelivered", label: "Delivered" },
              { key: "quantityInspected", label: "Inspected" },
              {
                key: "quantityAccepted",
                label: "Accepted",
                semanticColor: "accepted",
              },
              {
                key: "quantityRejected",
                label: "Rejected",
                semanticColor: "rejected",
              },
              { key: "unit", label: "Unit" },
              { key: "remarks", label: "Remarks / Defect Details" },
            ],
            blankRows: 4,
            emptyMessage:
              "No individual line items registered. Full delivery inspected as described.",
            getRows: (record) => {
              const items = readValue(record, "items");
              if (!Array.isArray(items)) return [];
              return items.map((item, index) => ({
                number: index + 1,
                description: readValue(item, "description"),
                specificationRef: readValue(item, "specificationRef"),
                quantityDelivered: readValue(item, "quantityDelivered"),
                quantityInspected: readValue(item, "quantityInspected"),
                quantityAccepted: readValue(item, "quantityAccepted"),
                quantityRejected: readValue(item, "quantityRejected"),
                unit: readValue(item, "unit"),
                remarks: readValue(item, "remarks"),
              }));
            },
          },
        ],
      },
      {
        title: "4.0 Inspection Observations & Required Actions",
        fields: [
          formField("QA/QC Inspection Notes", "inspectionNotes", {
            fullWidth: true,
          }),
          formField("Defects / Non-Conformance", "rejectionReasons", {
            fullWidth: true,
          }),
          formField("Mandatory Action Required", "actionRequired", {
            fullWidth: true,
          }),
        ],
      },
      {
        title: "5.0 QA/QC Engineer Official Endorsement & Material Disposition",
        fields: [
          formField("Official Disposition Stamp", "disposition", {
            fullWidth: true,
            getValue: (record) =>
              firstValue(
                record,
                "qaqcSignOff.verdict",
                "consultantSignOff.verdict",
                "disposition",
              ),
          }),
          formField("QA/QC Engineer", "qaqcSignOff.name", {
            getValue: (record) =>
              firstValue(
                record,
                "qaqcSignOff.name",
                "consultantSignOff.name",
                "inspectedBy.name",
              ),
          }),
          formField("Designation", "qaqcSignOff.designation", {
            getValue: (record) =>
              firstValue(
                record,
                "qaqcSignOff.designation",
                "inspectedBy.role",
              ) || "QA/QC Engineer",
          }),
          formField("Date of Endorsement", "qaqcSignOff.date", {
            getValue: (record) =>
              reportDate(
                firstValue(
                  record,
                  "qaqcSignOff.date",
                  "consultantSignOff.date",
                  "inspectionDate",
                ),
              ),
          }),
          formField("Endorsement Commentary & Testing Conditions", "qaqcSignOff.comments", {
            fullWidth: true,
            getValue: (record) =>
              firstValue(
                record,
                "qaqcSignOff.comments",
                "consultantSignOff.comments",
              ) ||
              "Materials inspected at site receiving laydown. Verified compliant with approved submittal & material specifications.",
          }),
        ],
      },
      {
        title: "6.0 Statutory Stakeholder Sign-Off Authorizations",
        tables: [
          {
            title: "",
            path: "stakeholders",
            columns: [
              { key: "role", label: "Authorization" },
              { key: "name", label: "Name" },
              { key: "designation", label: "Designation" },
              { key: "date", label: "Date" },
              { key: "signature", label: "Signature / Stamp" },
            ],
            defaultRows: [
              {
                role: "QA/QC Engineer",
                name: "",
                designation: "QA/QC Engineer",
                date: "",
                signature: "________________",
              },
            ],
            getRows: (record) => {
              const stakeholders = readValue(record, "stakeholders");
              if (Array.isArray(stakeholders) && stakeholders.length) {
                return stakeholders.map((stakeholder) => ({
                  role: readValue(stakeholder, "role"),
                  name: readValue(stakeholder, "name"),
                  designation: readValue(stakeholder, "designation"),
                  date: reportDate(readValue(stakeholder, "signedAt")),
                  signature: readValue(stakeholder, "signed")
                    ? "Electronically authenticated"
                    : "________________",
                }));
              }
              return [
                {
                  role: "QA/QC Engineer",
                  name:
                    firstValue(
                      record,
                      "qaqcSignOff.name",
                      "inspectedBy.name",
                    ) || "",
                  designation:
                    firstValue(
                      record,
                      "qaqcSignOff.designation",
                      "inspectedBy.role",
                    ) || "QA/QC Engineer",
                  date: reportDate(
                    firstValue(
                      record,
                      "qaqcSignOff.date",
                      "inspectionDate",
                    ),
                  ),
                  signature: readValue(record, "qaqcSignOff.signed")
                    ? "Electronically authenticated"
                    : "________________",
                },
              ];
            },
          },
        ],
      },
      {
        title: "7.0 Attached Inspection Photos & Delivery Evidence",
        pageName: "MIR Appendix",
        tables: [
          {
            title: "Delivery Evidence",
            path: "photos",
            columns: [
              { key: "number", label: "Photo #" },
              { key: "reference", label: "Document / Image Reference" },
              { key: "caption", label: "Evidence Description" },
            ],
            imageColumnKey: "reference",
            imageRowHeight: 125,
            blankRows: 3,
            emptyMessage: "No inspection photos or delivery evidence attached.",
            defaultRows: [
              { number: 1, reference: "Attach photo here", caption: "Verified site delivery photograph / mill certificate attachment" },
              { number: 2, reference: "Attach photo here", caption: "Verified site delivery photograph / mill certificate attachment" },
              { number: 3, reference: "Attach photo here", caption: "Verified site delivery photograph / mill certificate attachment" },
            ],
            getRows: (record) => {
              const photos = readValue(record, "photos");
              if (!Array.isArray(photos)) return [];
              return photos.map((reference, index) => ({
                number: index + 1,
                reference,
                caption: "Verified site delivery photograph / mill certificate attachment",
              }));
            },
          },
        ],
      },
    ],
  },
  {
    id: "rfi",
    title: "Request for Information (RFI)",
    numberPath: "rfiNumber",
    titlePath: "title",
    load: (projectId, companyId) => dbService.getRFIs(projectId, companyId),
    sections: [
      {
        title: "Request Details",
        fields: fields(
          ["RFI Number", "rfiNumber"],
          ["Title", "title"],
          ["Discipline", "discipline"],
          ["Drawing Reference", "drawingReference"],
          ["Specification Clause", "specSection"],
          ["Raised By", "raisedByName"],
          ["Date Raised", "createdAt"],
          ["Response Due", "dueDate"],
          ["Status", "status"],
          ["Question", "question"],
          ["Response", "response"],
          ["Cost Impact", "costImpact"],
          ["Schedule Impact", "scheduleImpact"],
        ),
      },
    ],
  },
  {
    id: "itp",
    title: "Inspection & Test Plan (ITP)",
    numberPath: "itpNumber",
    titlePath: "title",
    load: (projectId, companyId) =>
      dbService.getITPPlans(projectId, companyId),
    sections: [
      {
        title: "ITP Document Information",
        fields: fields(
          ["ITP Number", "itpNumber"],
          ["Title", "title"],
          ["Discipline", "discipline"],
          ["Method Statement", "methodStatementRef"],
          ["Specification Section", "specSection"],
          ["Revision", "revision"],
          ["Status", "status"],
          ["Prepared By", "preparedBy"],
          ["Approved By", "approvedBy"],
        ),
        tables: [
          {
            title: "Inspection & Test Matrix",
            path: "items",
            columns: [
              { key: "itemNumber", label: "Item" },
              { key: "activity", label: "Activity / Inspection" },
              { key: "acceptanceCriteria", label: "Acceptance Criteria" },
              { key: "controlGate", label: "Control Gate" },
              { key: "responsibleParty", label: "Responsible Party" },
              { key: "records", label: "Records" },
            ],
          },
        ],
      },
    ],
  },
  {
    id: "concrete",
    title: "Concrete Cube Test Report",
    numberPath: "sampleId",
    titlePath: "elementName",
    load: (projectId, companyId) =>
      dbService.getCubeSamples(projectId, companyId),
    sections: [
      {
        title: "Specimen Information",
        fields: fields(
          ["Sample ID", "sampleId"],
          ["Element", "elementName"],
          ["Structure Element", "structureElement"],
          ["Level", "levelName"],
          ["Concrete Grade", "concreteGrade"],
          ["Supplier", "supplier"],
          ["Pour Reference", "pourReference"],
          ["Cast Date", "castDate"],
          ["Target 28-Day Strength (N/mm²)", "target28DayStrengthNmm2"],
          ["Status", "status"],
        ),
        tables: [
          {
            title: "Cube Strength Results",
            path: "tests",
            columns: [
              { key: "age", label: "Test Age" },
              { key: "testDate", label: "Test Date" },
              { key: "compressiveStrengthNmm2", label: "Strength (N/mm²)" },
              { key: "averageStrengthNmm2", label: "Average Strength" },
              { key: "status", label: "Result" },
            ],
          },
        ],
      },
    ],
  },
  {
    id: "daily-log",
    title: "Daily Site Log",
    numberPath: "logNumber",
    titlePath: "generalConditions.date",
    load: (projectId, companyId) =>
      dbService.getDailySiteLogs(projectId, companyId),
    sections: [
      {
        title: "Daily Site Conditions",
        fields: fields(
          ["Log Number", "logNumber"],
          ["Date", "generalConditions.date"],
          ["Shift", "generalConditions.shift"],
          ["Weather", "generalConditions.weather"],
          ["Temperature", "generalConditions.temperature"],
          ["Site Status", "generalConditions.siteStatus"],
          ["Status", "status"],
          ["Prepared By", "createdByName"],
        ),
        tables: [
          {
            title: "Site Activities",
            path: "activities",
            columns: [
              { key: "trade", label: "Trade" },
              { key: "description", label: "Activity" },
              { key: "elementName", label: "Element" },
              { key: "manpower", label: "Manpower" },
              { key: "status", label: "Status" },
            ],
          },
          {
            title: "Site Manpower",
            path: "manpower",
            columns: [
              { key: "trade", label: "Trade" },
              { key: "contractor", label: "Contractor" },
              { key: "headCount", label: "Head Count" },
              { key: "hoursWorked", label: "Hours Worked" },
              { key: "totalManHours", label: "Total Man-Hours" },
            ],
          },
        ],
      },
    ],
  },
  {
    id: "ptp",
    title: "Official Permit to Pour (PTP) Authorization",
    numberPath: "ptpNumber",
    titlePath: "elementName",
    load: (projectId, companyId) =>
      dbService.getPermitsToPour(projectId, companyId),
    formLayout: {
      headerFields: [
        formField("PTP Ref", "ptpNumber", {
          getValue: (record) =>
            firstValue(record, "permitNumber", "ptpNumber"),
        }),
        formField("Scheduled Pour", "plannedPourDate", {
          getValue: (record) => {
            const date = reportDate(
              firstValue(record, "pourDate", "plannedPourDate"),
            );
            const time = firstValue(
              record,
              "pourTime",
              "plannedPourTime",
            );
            return time ? `${date} (${String(time)})` : date;
          },
        }),
        { label: "Status", path: "status", semanticColor: "status" },
      ],
      footer: "CONFIDENTIAL — COLLECTION DEVELOPMENTS LTD",
      fitToSinglePage: true,
    },
    sections: [
      {
        title: "1.0 Structural Element & Location Parameters",
        fields: [
          formField("Building / Block", "building", {
            getValue: (record) =>
              readValue(record, "building") || "Main Structure",
          }),
          formField("Level / Floor", "floor", {
            getValue: (record) =>
              firstValue(record, "floor", "levelName"),
          }),
          formField("Structural Element", "elementName", {
            getValue: (record) => {
              const name = readValue(record, "elementName");
              const id = readValue(record, "elementId");
              return name ? `${name}${id ? ` : ${id}` : ""}` : "";
            },
          }),
          formField("Grid Axis / Zone", "elementRef", {
            getValue: (record) =>
              firstValue(record, "elementRef", "zone", "gridAxis"),
          }),
        ],
      },
      {
        title: "2.0 Concrete Mix Specifications & Batching Logistics",
        fields: [
          { label: "Specified Grade", path: "concreteGrade" },
          formField("Est. Volume", "estimatedVolume", {
            getValue: (record) => {
              const volume = firstValue(
                record,
                "estimatedVolume",
                "targetVolumeM3",
              );
              return volume === undefined ? "" : `${String(volume)} m³`;
            },
          }),
          formField("Batching Plant", "supplier", {
            getValue: (record) =>
              firstValue(
                record,
                "supplier",
                "batchingPlant",
                "supplierBatchPlant",
              ),
          }),
          formField("Inspected By", "issuedByName", {
            getValue: (record) =>
              firstValue(record, "inspectedBy", "issuedByName"),
          }),
        ],
      },
      {
        title: "3.0 Mandatory Pre-Pour Inspection Checklist (Hold Point Clearance)",
        tables: [
          {
            title: "",
            path: "checklistItems",
            columns: [
              {
                key: "status",
                label: "Status",
                semanticColor: "result",
              },
              { key: "category", label: "Discipline / Category" },
              { key: "label", label: "Verification Parameter" },
            ],
            defaultRows: createDefaultPermitChecklist().map((item) => ({
              status: "",
              category: item.category,
              label: item.label,
            })),
            getRows: (record) => {
              const items = readValue(record, "checklistItems");
              if (!Array.isArray(items)) return [];
              return items.map((item) => ({
                status: readValue(item, "status"),
                category: readValue(item, "category"),
                label: readValue(item, "label"),
              }));
            },
          },
        ],
      },
      {
        title: "4.0 Statutory Authorizations & Stakeholder Sign-Off Block",
        tables: [
          {
            title: "",
            path: "stakeholders",
            columns: [
              { key: "role", label: "Required Authorization" },
              { key: "name", label: "Name" },
              { key: "sign", label: "Sign" },
              { key: "date", label: "Date" },
            ],
            defaultRows: [
              { role: "QA/QC Engineer Required", name: "", sign: "________________________", date: "____ / ____ / 20__" },
              { role: "Site / Construction Manager Required", name: "", sign: "________________________", date: "____ / ____ / 20__" },
              { role: "Structural Consultant / Engineer Required", name: "", sign: "________________________", date: "____ / ____ / 20__" },
            ],
            getRows: (record) => {
              const stakeholders = readValue(record, "stakeholders");
              if (Array.isArray(stakeholders) && stakeholders.length) {
                return stakeholders.map((stakeholder) => ({
                  role: readValue(stakeholder, "role"),
                  name: readValue(stakeholder, "name"),
                  sign: readValue(stakeholder, "signed")
                    ? "Electronically authenticated"
                    : "________________________",
                  date: reportDate(readValue(stakeholder, "signedAt")),
                }));
              }
              const roles = [
                ["QA/QC Engineer Required", "qaqcLeadEngineer"],
                ["Site / Construction Manager Required", "siteEngineer"],
                ["Structural Consultant / Engineer Required", "consultantEngineer"],
              ] as const;
              return roles.map(([role, key]) => {
                const signoff = readValue(
                  record,
                  `clearanceSignatures.${key}`,
                );
                return {
                  role,
                  name: readValue(signoff, "name") || "",
                  sign: readValue(signoff, "signed")
                    ? "Electronically authenticated"
                    : "________________________",
                  date: reportDate(readValue(signoff, "signedAt")),
                };
              });
            },
          },
        ],
      },
    ],
  },
  {
    id: "steel",
    title: "Steel Rebar Test Report",
    numberPath: "testNumber",
    titlePath: "heatNumber",
    load: (projectId, companyId) =>
      dbService.getSteelTests(projectId, companyId),
    sections: [
      {
        title: "Material & Laboratory Results",
        fields: fields(
          ["Test Number", "testNumber"],
          ["Heat Number", "heatNumber"],
          ["Supplier", "supplier"],
          ["Mill", "millName"],
          ["Bar Diameter (mm)", "barDiameterMm"],
          ["Steel Grade", "steelGrade"],
          ["Sampling Date", "samplingDate"],
          ["Test Date", "testDate"],
          ["Yield Strength (N/mm²)", "yieldStrengthNmm2"],
          ["Ultimate Tensile Strength (N/mm²)", "ultimateTensileStrengthNmm2"],
          ["Yield Ratio", "yieldRatio"],
          ["Elongation (%)", "elongationPercentage"],
          ["Bend Test", "bendTestResult"],
          ["Rebend Test", "rebendTestResult"],
          ["Overall Result", "overallStatus"],
        ),
      },
    ],
  },
  {
    id: "bar-cutting",
    title: "Bar Cutting Schedule (BBS)",
    numberPath: "scheduleNumber",
    titlePath: "title",
    load: (projectId, companyId) =>
      dbService.getBarCuttingSchedules(projectId, companyId),
    sections: [
      {
        title: "Schedule Information",
        fields: fields(
          ["Schedule Number", "scheduleNumber"],
          ["Title", "title"],
          ["Level", "levelName"],
          ["Diameter (mm)", "diameterMm"],
          ["Supplier", "supplier"],
          ["Heat Number", "heatNumber"],
          ["Status", "status"],
          ["Total Cut Weight (kg)", "summary.totalCutWeightKg"],
          ["Stock Bars Used", "summary.totalStockBarsUsed"],
          ["Scrap Weight (kg)", "summary.totalScrapWeightKg"],
        ),
        tables: [
          {
            title: "Bar Bending Schedule Items",
            path: "bbsItems",
            columns: [
              { key: "barMark", label: "Bar Mark" },
              { key: "diameter", label: "Diameter (mm)" },
              { key: "shapeCode", label: "Shape Code" },
              { key: "lengthMm", label: "Length (mm)" },
              { key: "quantity", label: "Quantity" },
              { key: "totalWeightKg", label: "Total Weight (kg)" },
            ],
          },
        ],
      },
    ],
  },
  {
    id: "delivery",
    title: "Material Delivery Report",
    numberPath: "deliveryNoteNumber",
    titlePath: "materialName",
    load: (projectId, companyId) =>
      dbService.getDeliveries(projectId, companyId),
    sections: [
      {
        title: "Delivery & Receiving Inspection",
        fields: fields(
          ["Delivery Note", "deliveryNoteNumber"],
          ["Delivery Date", "deliveryDate"],
          ["Material", "materialName"],
          ["Supplier", "supplier"],
          ["Quantity Received", "quantityReceived"],
          ["Quantity Accepted", "quantityAccepted"],
          ["Quantity Rejected", "quantityRejected"],
          ["Unit", "unit"],
          ["Batch / Heat Number", "batchNumber"],
          ["Truck Number", "vehicleTruckNumber"],
          ["Trade", "trade"],
          ["QA/QC Status", "status"],
          ["Rejection Reason", "rejectionReason"],
          ["Linked NCR", "ncrNumber"],
          ["QA/QC Remarks", "qaqcRemarks"],
        ),
      },
    ],
  },
  {
    id: "punch-list",
    title: "Punch List / Snag Report",
    numberPath: "punchNumber",
    titlePath: "title",
    load: (projectId, companyId) =>
      dbService.getRoomPunchItems(projectId, companyId),
    sections: [
      {
        title: "Snag Identification",
        fields: fields(
          ["Punch Number", "punchNumber"],
          ["Building", "building"],
          ["Level", "levelName"],
          ["Unit", "unitName"],
          ["Room", "roomName"],
          ["Element Reference", "elementRef"],
          ["Trade", "trade"],
          ["Severity", "severity"],
          ["Title", "title"],
          ["Description", "description"],
          ["Contractor", "contractorName"],
          ["Target Rectification Date", "dueDate"],
          ["Status", "stageStatus"],
          ["Rectification Notes", "rectificationNotes"],
          ["Sign-Off Remarks", "signoffRemarks"],
        ),
      },
    ],
  },
  {
    id: "toc",
    title: "Taking Over Certificate (TOC)",
    numberPath: "tocNumber",
    titlePath: "scope",
    load: (projectId, companyId) =>
      dbService.getTakingOverCertificates(projectId, companyId),
    sections: [
      {
        title: "Handover Certificate",
        fields: fields(
          ["Certificate Number", "tocNumber"],
          ["Building", "building"],
          ["Level", "levelName"],
          ["Unit", "unitName"],
          ["Scope", "scope"],
          ["Generated Date", "createdAt"],
          ["Warranty (Months)", "warrantyMonths"],
          ["Status", "status"],
          ["Prepared By", "preparedBy"],
          ["Client Representative", "clientRepresentative"],
          ["Consultant", "consultant"],
          ["Outstanding Items", "outstandingItems"],
          ["Remarks", "remarks"],
        ),
      },
    ],
  },
];

const recordLabel = (
  record: object,
  template: ReportTemplateDefinition,
): string => {
  const number = readValue(record, template.numberPath);
  const title = readValue(record, template.titlePath);
  const identity = number ? String(number) : String(title || "Report");
  return title && String(title) !== identity
    ? `${identity} — ${String(title)}`
    : identity;
};

const displayValue = (value: unknown) => {
  if (value === undefined || value === null || value === "") return "—";
  if (Array.isArray(value)) return `${value.length} item${value.length === 1 ? "" : "s"}`;
  if (typeof value === "object") return "See detail sheet";
  return String(value);
};

const getRecordId = (record: object, index: number) =>
  String(readValue(record, "id") ?? index);

export const ReportTemplatesPage: React.FC = () => {
  const { projectId } = useParams<{ projectId?: string }>();
  const { activeProject } = useProjectStore();
  const { company, currentUser } = useAuthStore();
  const { updateCompany } = useCompany();
  const currentProjectId = activeProject?.id || projectId || "";
  const currentCompanyId =
    currentUser?.companyId || company?.id || activeProject?.companyId || "";

  const [mode, setMode] = useState<ExportMode>("saved");
  const [templateId, setTemplateId] = useState(REPORT_TEMPLATES[0].id);
  const [records, setRecords] = useState<object[]>([]);
  const [selectedRecordId, setSelectedRecordId] = useState("");
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [savingSignatoryDefaults, setSavingSignatoryDefaults] = useState(false);
  const [personnelNames, setPersonnelNames] = useState<string[]>([]);
  const savedSignatoryDefaults =
    company?.settings?.reportSignatoryDefaults?.[templateId];
  const [signatories, setSignatories] = useState<PrintableReportSignatory[]>([]);

  const template = useMemo(
    () => REPORT_TEMPLATES.find((item) => item.id === templateId)!,
    [templateId],
  );
  const selectedRecord = records.find(
    (record, index) => getRecordId(record, index) === selectedRecordId,
  );
  const recordSignatories = getSignatoryAssignments(
    readValue(selectedRecord, "reportSignatories"),
  );

  useEffect(() => {
    let active = true;
    if (!currentCompanyId) {
      setPersonnelNames([]);
      return () => {
        active = false;
      };
    }

    dbService
      .getUsers(currentCompanyId)
      .then((users) => {
        if (!active) return;
        setPersonnelNames(
          Array.from(
            new Set(
              users
                .filter(
                  (user) =>
                    user.isActive !== false &&
                    user.status !== "INACTIVE" &&
                    user.status !== "SUSPENDED",
                )
                .map((user) => user.fullName?.trim())
                .filter((name): name is string => Boolean(name)),
            ),
          ).sort((first, second) => first.localeCompare(second)),
        );
      })
      .catch((error: unknown) => {
        console.error("Failed to load personnel for report signatories:", error);
        if (active) {
          setPersonnelNames([]);
          toast.error("Personnel could not be loaded. You can still enter names manually.");
        }
      });

    return () => {
      active = false;
    };
  }, [currentCompanyId]);

  useEffect(() => {
    if (recordSignatories.length > 0) {
      setSignatories(recordSignatories);
      return;
    }
    if (savedSignatoryDefaults?.length) {
      setSignatories(getSignatoryAssignments(savedSignatoryDefaults));
      return;
    }
    setSignatories(
      (SIGNATORY_ROLE_PRESETS[templateId] || [
        "Prepared By",
        "Reviewed By",
        "Approved By",
      ]).map((role) => ({ role, name: "" })),
    );
  }, [templateId, selectedRecordId, savedSignatoryDefaults, selectedRecord]);

  const handleSaveSignatoryDefaults = async () => {
    if (!currentCompanyId) {
      toast.error("Choose an organization before saving signatory defaults.");
      return;
    }
    setSavingSignatoryDefaults(true);
    try {
      await updateCompany({
        settings: {
          reportSignatoryDefaults: {
            ...(company?.settings?.reportSignatoryDefaults || {}),
            [templateId]: signatories.map((signatory) => ({
              role: signatory.role.trim(),
              name: signatory.name.trim(),
            })),
          },
        },
      });
      toast.success(`${template.title} signatory defaults saved.`);
    } catch (error) {
      console.error("Failed to save report signatory defaults:", error);
      toast.error("Could not save signatory defaults.");
    } finally {
      setSavingSignatoryDefaults(false);
    }
  };

  const updateSignatory = (
    index: number,
    update: Partial<PrintableReportSignatory>,
  ) => {
    setSignatories((previous) =>
      previous.map((signatory, currentIndex) =>
        currentIndex === index ? { ...signatory, ...update } : signatory,
      ),
    );
  };

  useEffect(() => {
    let active = true;
    setRecords([]);
    setSelectedRecordId("");

    if (!currentProjectId) {
      setLoading(false);
      return () => {
        active = false;
      };
    }

    setLoading(true);
    template
      .load(currentProjectId, currentCompanyId)
      .then((items) => {
        if (!active) return;
        setRecords(items);
        const firstId = items[0] ? getRecordId(items[0], 0) : "";
        setSelectedRecordId(firstId);
      })
      .catch((error: unknown) => {
        console.error(`Failed to load ${template.title} records:`, error);
        if (active) {
          setRecords([]);
          toast.error(`Could not load ${template.title} records.`);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [template, currentProjectId, currentCompanyId]);

  const handleExport = async () => {
    const record = mode === "saved" ? selectedRecord : undefined;
    if (mode === "saved" && !record) {
      toast.error("Choose a saved report or switch to a blank template.");
      return;
    }

    setExporting(true);
    try {
      const reportNumber = record
        ? String(readValue(record, template.numberPath) || "Report")
        : "Blank Template";
      const fileName = `${activeProject?.name || "Project"}-${reportNumber}-${mode === "blank" ? "Template" : "Report"}`;
      if (template.id === "site-observation") {
        await exportSiteCommentsReportExcel({
          fileName,
          reportNumber,
          companyName:
            company?.name ||
            String(readValue(record, "companyName") || "Corporate Quality Framework"),
          companyAddress: company?.address,
          companyEmail: company?.email,
          companyPhone: company?.phone,
          companyLogoUrl: company?.logoUrl || company?.logo,
          projectName:
            activeProject?.name ||
            String(readValue(record, "projectName") || "Site Construction Operations"),
          record,
          signatories,
        });
      } else {
        await exportPrintableReportExcel({
          fileName,
          reportTitle: template.title,
          reportNumber,
          companyName: company?.name || "Company",
          projectName: activeProject?.name || "Project",
          projectCode: activeProject?.code,
          record,
          sections: template.sections,
          formLayout: template.formLayout,
          signatories,
        });
      }
      toast.success(
        `${template.title} ${mode === "blank" ? "template" : "report"} exported to Excel.`,
      );
    } catch (error) {
      console.error(`Failed to export ${template.title}:`, error);
      toast.error(`Failed to export ${template.title} to Excel.`);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300 pb-12">
      <header className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="mb-1 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            <FileSpreadsheet className="h-4 w-4" />
            <span>Print-Ready Excel Exports</span>
          </div>
          <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white">
            Report Templates
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Export saved reports or blank forms with print-style layouts for {activeProject?.name || "this project"}.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-950">
          <button
            type="button"
            onClick={() => setMode("saved")}
            className={`rounded-lg px-3 py-2 text-xs font-bold transition ${
              mode === "saved"
                ? "bg-brand-600 text-white shadow-sm"
                : "text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            Saved Reports
          </button>
          <button
            type="button"
            onClick={() => setMode("blank")}
            className={`rounded-lg px-3 py-2 text-xs font-bold transition ${
              mode === "blank"
                ? "bg-brand-600 text-white shadow-sm"
                : "text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            Blank Templates
          </button>
        </div>
      </header>

      <ModuleTabNav
        items={[
          {
            label: "Quality Analytics & KPIs",
            path: "/project/reporting",
            icon: FileText,
          },
          {
            label: "Weekly Quality Reports",
            path: "/project/weekly-reports",
            icon: Calendar,
          },
          {
            label: "Report Templates",
            path: "/project/report-templates",
            icon: FileSpreadsheet,
          },
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(280px,0.8fr)_minmax(0,1.2fr)]">
        <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div>
            <label
              htmlFor="report-template"
              className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-500"
            >
              Report template
            </label>
            <select
              id="report-template"
              value={templateId}
              onChange={(event) => setTemplateId(event.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-semibold text-slate-800 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              {REPORT_TEMPLATES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                </option>
              ))}
            </select>
          </div>

          {mode === "saved" && (
            <div>
              <label
                htmlFor="saved-report"
                className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-500"
              >
                Saved report
              </label>
              <select
                id="saved-report"
                value={selectedRecordId}
                onChange={(event) => setSelectedRecordId(event.target.value)}
                disabled={loading || records.length === 0}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-brand-500 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {records.length === 0 && (
                  <option value="">
                    {loading ? "Loading reports..." : "No saved reports found"}
                  </option>
                )}
                {records.map((record, index) => {
                  const id = getRecordId(record, index);
                  return (
                    <option key={id} value={id}>
                      {recordLabel(record, template)}
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-950">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100">
                  <UserRound className="h-4 w-4 text-brand-600 dark:text-brand-400" />
                  Signatories for this report
                </h2>
                <p className="mt-1 text-[11px] text-slate-500">
                  Names are printed for signing; they do not mark the report as approved.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setSignatories((previous) => [
                    ...previous,
                    { role: "", name: "" },
                  ])
                }
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Add signatory
              </button>
            </div>

            <datalist id={`report-personnel-${templateId}`}>
              {personnelNames.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>

            <div className="space-y-2">
              {signatories.map((signatory, index) => (
                <div
                  key={`${templateId}-signatory-${index}`}
                  className="grid gap-2 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)_auto]"
                >
                  <label className="sr-only" htmlFor={`signatory-role-${index}`}>
                    Signatory role
                  </label>
                  <input
                    id={`signatory-role-${index}`}
                    value={signatory.role}
                    onChange={(event) =>
                      updateSignatory(index, { role: event.target.value })
                    }
                    placeholder="Role (e.g. Approved by)"
                    className="min-h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  <label className="sr-only" htmlFor={`signatory-name-${index}`}>
                    Personnel name
                  </label>
                  <input
                    id={`signatory-name-${index}`}
                    value={signatory.name}
                    onChange={(event) =>
                      updateSignatory(index, { name: event.target.value })
                    }
                    list={`report-personnel-${templateId}`}
                    placeholder="Choose personnel or type a name"
                    className="min-h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setSignatories((previous) =>
                        previous.filter((_, currentIndex) => currentIndex !== index),
                      )
                    }
                    aria-label={`Remove signatory ${index + 1}`}
                    className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:border-red-300 hover:text-red-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={handleSaveSignatoryDefaults}
              disabled={savingSignatoryDefaults}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-brand-200 bg-white px-3 text-xs font-bold text-brand-700 hover:bg-brand-50 disabled:opacity-60 dark:border-brand-900 dark:bg-slate-900 dark:text-brand-300 dark:hover:bg-brand-950/30"
            >
              {savingSignatoryDefaults && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              )}
              {savingSignatoryDefaults
                ? "Saving defaults..."
                : `Save as ${template.title} defaults`}
            </button>
          </section>

          <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={handleExport}
              disabled={
                exporting ||
                loading ||
                (mode === "saved" && !selectedRecord)
              }
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {exporting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileSpreadsheet className="h-4 w-4" />
              )}
              {exporting ? "Preparing Excel..." : "Export Excel"}
            </button>
            {mode === "saved" && !selectedRecord && !loading && (
              <button
                type="button"
                onClick={() => setMode("blank")}
                className="text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400"
              >
                Use blank template instead
              </button>
            )}
          </div>

          {loading && (
            <p className="flex items-center gap-2 text-xs text-slate-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Loading {template.title} records...
            </p>
          )}
          {mode === "saved" && !loading && records.length === 0 && (
            <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
              There are no saved {template.title.toLowerCase()} records in this project. Switch to Blank Templates to download a fill-in workbook.
            </p>
          )}
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                <Printer className="h-4 w-4 text-brand-500" />
                Print Layout Preview
              </div>
              <p className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                {template.title}
              </p>
            </div>
            {mode === "saved" && selectedRecord && (
              <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {String(readValue(selectedRecord, template.numberPath) || "Report")}
              </span>
            )}
          </div>

          <div className="m-4 border border-slate-300 bg-white p-4 text-slate-900 shadow-inner sm:m-6 sm:p-6">
            <div className="border-b-2 border-slate-800 pb-3 text-center">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">
                {company?.name || "Company"}
              </p>
              <h2 className="mt-1 text-lg font-black uppercase tracking-wide">
                {template.title}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {activeProject?.name || "Project"}
              </p>
            </div>

            {template.sections.map((section) => (
              <div key={section.title} className="mt-4">
                <h3 className="border-y border-slate-300 bg-slate-100 px-2 py-1.5 text-[10px] font-black uppercase tracking-wide">
                  {section.title}
                </h3>
                {!!section.fields?.length && (
                  <div className="grid grid-cols-1 sm:grid-cols-2">
                    {section.fields.map((field) => (
                      <div
                        key={field.path}
                        className="grid min-h-9 grid-cols-[minmax(100px,0.8fr)_minmax(0,1.2fr)] border-b border-slate-200 text-[10px]"
                      >
                        <span className="border-r border-slate-200 bg-slate-50 p-2 font-bold">
                          {field.label}
                        </span>
                        <span className="p-2">
                          {mode === "saved" && selectedRecord
                            ? displayValue(
                                field.getValue
                                  ? field.getValue(selectedRecord)
                                  : readValue(selectedRecord, field.path),
                              )
                            : field.blankValue || " "}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                {section.tables?.map((table) => {
                  const rows = selectedRecord
                    ? readValue(selectedRecord, table.path)
                    : undefined;
                  return (
                    <div
                      key={table.path}
                      className="mt-2 border border-slate-200"
                    >
                      <div className="bg-slate-50 px-2 py-1 text-[10px] font-bold">
                        {table.title}
                      </div>
                      <div className="flex flex-wrap gap-2 border-t border-slate-200 p-2 text-[9px] text-slate-500">
                        {table.columns.map((column) => (
                          <span
                            key={column.key}
                            className="rounded border border-slate-200 px-2 py-1 font-semibold"
                          >
                            {column.label}
                          </span>
                        ))}
                        <span className="ml-auto">
                          {Array.isArray(rows) ? `${rows.length} rows` : "Blank rows included in template"}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
            {signatories.length > 0 && (
              <div className="mt-4 border border-slate-300">
                <h3 className="border-b border-slate-300 bg-slate-100 px-2 py-1.5 text-[10px] font-black uppercase tracking-wide">
                  Signatories — signature required
                </h3>
                {signatories.map((signatory, index) => (
                  <div
                    key={`preview-signatory-${index}`}
                    className="grid min-h-9 grid-cols-[minmax(90px,0.8fr)_minmax(0,1.2fr)] border-b border-slate-200 text-[10px] last:border-b-0 sm:grid-cols-[minmax(100px,0.8fr)_minmax(0,1.2fr)_minmax(140px,1fr)]"
                  >
                    <span className="border-r border-slate-200 bg-slate-50 p-2 font-bold">
                      {signatory.role || "Role"}
                    </span>
                    <span className="border-r border-slate-200 p-2">
                      {signatory.name || "Name"}
                    </span>
                    <span className="col-span-2 p-2 text-slate-500 sm:col-span-1">
                      Signature: __________________ Date: __________
                    </span>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-5 border-t border-slate-300 pt-2 text-[9px] text-slate-500">
              Controlled document • {mode === "blank" ? "Blank Template" : "Saved Report"} • Page 1
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

export default ReportTemplatesPage;
