import React, { useState } from "react";
import { toast } from "react-hot-toast";
import { FileSpreadsheet } from "lucide-react";

interface ExcelExportButtonProps {
  fileName: string;
  sheetName: string;
  rows?: readonly object[];
  sheets?: readonly { name: string; rows: readonly object[] }[];
  label?: string;
  className?: string;
}

type ExportRow = Record<string, unknown>;

const flattenRecord = (record: object): ExportRow => {
  const flattened: ExportRow = {};

  const visit = (value: unknown, path: string) => {
    if (value === undefined) return;
    if (value === null) {
      flattened[path] = "";
      return;
    }
    if (value instanceof Date) {
      flattened[path] = value.toISOString();
      return;
    }
    if (Array.isArray(value)) {
      flattened[path] = JSON.stringify(value);
      return;
    }
    if (typeof value === "object") {
      Object.entries(value).forEach(([key, nestedValue]) => {
        visit(nestedValue, path ? `${path}.${key}` : key);
      });
      return;
    }
    flattened[path] = value;
  };

  visit(record, "");
  return flattened;
};

const formatHeader = (key: string) =>
  key
    .split(".")
    .map((part) =>
      part
        .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
        .replace(/^./, (character) => character.toUpperCase()),
    )
    .join(" / ");

const createWorksheet = (
  workbook: import("exceljs").Workbook,
  name: string,
  rows: readonly object[],
) => {
  const safeName = name.replace(/[\\/*?:[\]]/g, " ").slice(0, 31) || "Report";
  const worksheet = workbook.addWorksheet(safeName);
  const flattenedRows = rows.map(flattenRecord);
  const columns = Array.from(
    new Set(flattenedRows.flatMap((row) => Object.keys(row))),
  );

  if (columns.length === 0) {
    worksheet.addRow(["No records"]);
    return;
  }

  worksheet.columns = columns.map((key) => ({
    header: formatHeader(key),
    key,
    width: Math.min(
      50,
      Math.max(
        14,
        formatHeader(key).length,
        flattenedRows.reduce(
          (width, row) => Math.max(width, String(row[key] ?? "").length),
          0,
        ),
      ),
    ),
  }));
  worksheet.addRows(flattenedRows);
  worksheet.views = [{ state: "frozen", ySplit: 1 }];
  worksheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: columns.length },
  };

  const header = worksheet.getRow(1);
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF334155" },
  };
};

export function ExcelExportButton({
  fileName,
  sheetName,
  rows = [],
  sheets,
  label = "Export Excel",
  className,
}: ExcelExportButtonProps) {
  const [isExporting, setIsExporting] = useState(false);
  const exportSheets = sheets || [{ name: sheetName, rows }];
  const hasRows = exportSheets.some((sheet) => sheet.rows.length > 0);

  const handleExport = async () => {
    if (!hasRows || isExporting) return;

    setIsExporting(true);
    try {
      const ExcelJS = await import("exceljs");
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "JQMS";
      workbook.subject = `${sheetName} export`;
      workbook.title = sheetName;

      const worksheetNames = new Set<string>();
      exportSheets.forEach((sheet, index) => {
        const baseName =
          sheet.name.replace(/[\\/*?:[\]]/g, " ").slice(0, 31) || "Report";
        let uniqueName = baseName;
        let suffix = 2;
        while (worksheetNames.has(uniqueName)) {
          const suffixText = ` ${suffix++}`;
          uniqueName = `${baseName.slice(0, 31 - suffixText.length)}${suffixText}`;
        }
        worksheetNames.add(uniqueName);
        createWorksheet(workbook, uniqueName, sheet.rows);
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${fileName.replace(/[\\/:*?"<>|]/g, "-")}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
      toast.success(`${sheetName} exported to Excel.`);
    } catch (error) {
      console.error(`Failed to export ${sheetName} to Excel:`, error);
      toast.error(`Failed to export ${sheetName} to Excel.`);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleExport}
      disabled={!hasRows || isExporting}
      className={
        className ||
        "inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-950"
      }
      title={!hasRows ? "No report data to export" : label}
    >
      <FileSpreadsheet className="h-4 w-4" />
      {isExporting ? "Exporting..." : label}
    </button>
  );
}
