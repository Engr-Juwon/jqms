import ExcelJS from "exceljs";

export interface PrintableReportField {
  label: string;
  path: string;
  blankValue?: string;
  fullWidth?: boolean;
  semanticColor?: PrintableReportSemanticColor;
  getValue?: (record?: object) => unknown;
}

export type PrintableReportSemanticColor =
  | "status"
  | "severity"
  | "deadline"
  | "result"
  | "result-text"
  | "accepted"
  | "rejected"
  | "info";

export interface PrintableReportTable {
  title: string;
  path: string;
  columns: Array<{
    key: string;
    label: string;
    semanticColor?: PrintableReportSemanticColor;
  }>;
  blankRows?: number;
  defaultRows?: Array<Record<string, unknown>>;
  getRows?: (record?: object) => Array<Record<string, unknown>>;
  emptyMessage?: string;
  imageColumnKey?: string;
  imageRowHeight?: number;
}

export interface PrintableReportSection {
  title: string;
  showTitle?: boolean;
  fields?: PrintableReportField[];
  tables?: PrintableReportTable[];
  pageName?: string;
}

export interface PrintableExcelReportFormLayout {
  subtitles?: string[] | ((projectName: string, projectCode?: string) => string[]);
  headerFields?: PrintableReportField[];
  footer?: string;
  fitToSinglePage?: boolean;
  orientation?: "portrait" | "landscape";
  titleColor?: string | ((record?: object) => string);
}

export interface PrintableExcelReportOptions {
  fileName: string;
  reportTitle: string;
  reportNumber: string;
  companyName: string;
  projectName: string;
  projectCode?: string;
  record?: object;
  sections: PrintableReportSection[];
  formLayout?: PrintableExcelReportFormLayout;
  signatories?: PrintableReportSignatory[];
}

export interface PrintableReportSignatory {
  role: string;
  name: string;
}

const getPathValue = (source: unknown, path: string): unknown =>
  path.split(".").reduce<unknown>((value, key) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return undefined;
    }
    return Object.entries(value).find(([entryKey]) => entryKey === key)?.[1];
  }, source);

const toCellValue = (value: unknown): string | number | boolean => {
  if (value === undefined || value === null) return "";
  if (value instanceof Date) return value.toLocaleString();
  if (Array.isArray(value) || typeof value === "object") {
    return JSON.stringify(value);
  }
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return value;
  }
  return String(value);
};

const safeSheetName = (name: string) =>
  name.replace(/[\\/*?:[\]]/g, " ").slice(0, 31) || "Report";

const reportColors = {
  navy: "FF0F172A",
  orange: "FFEA580C",
  severityHigh: {
    fill: "FFFFEDD5",
    text: "FFEA580C",
    border: "FFFDBA74",
  },
  success: {
    fill: "FFDCFCE7",
    text: "FF15803D",
    border: "FF86EFAC",
  },
  danger: {
    fill: "FFFEE2E2",
    text: "FFB91C1C",
    border: "FFFCA5A5",
  },
  warning: {
    fill: "FFFEF3C7",
    text: "FFB45309",
    border: "FFFCD34D",
  },
  info: {
    fill: "FFE0F2FE",
    text: "FF0369A1",
    border: "FF7DD3FC",
  },
  neutral: {
    fill: "FFF1F5F9",
    text: "FF64748B",
    border: "FFCBD5E1",
  },
};

const getSemanticColor = (
  semanticColor: PrintableReportSemanticColor | undefined,
  value: unknown,
): { fill?: string; text: string; border?: string } | undefined => {
  if (value === undefined || value === null || value === "") return undefined;
  const normalized = String(toCellValue(value))
    .replace(/[_-]/g, " ")
    .trim()
    .toUpperCase();

  if (semanticColor === "deadline") return { text: "FFDC2626" };
  if (semanticColor === "info") return reportColors.info;
  if (semanticColor === "accepted") return { text: "FF15803D" };
  if (semanticColor === "rejected") {
    return {
      text: Number(value) > 0 ? "FFB91C1C" : "FF64748B",
    };
  }
  if (semanticColor === "severity") {
    if (/CRITICAL|STOP WORK/.test(normalized)) return reportColors.danger;
    if (/HIGH/.test(normalized)) return reportColors.severityHigh;
    if (/MEDIUM|MODERATE/.test(normalized)) return reportColors.warning;
    return reportColors.info;
  }
  if (semanticColor === "result" || semanticColor === "result-text") {
    if (semanticColor === "result-text") {
      const badgeColors = getSemanticColor("result", value);
      return badgeColors ? { text: badgeColors.text } : undefined;
    }
    if (/^(N\/A|NA|NOT APPLICABLE)$/.test(normalized)) return reportColors.neutral;
    if (/DAMAGED|MISSING|REJECTED|FAIL|NON COMPLIANT/.test(normalized)) {
      return reportColors.danger;
    }
    if (/COMPROMISED|PENDING|HOLD/.test(normalized)) return reportColors.warning;
    if (/SATISFACTORY|SOUND|PROVIDED|PASS|APPROVED|ACCEPTED|VERIFIED|COMPLIANT/.test(normalized)) {
      return reportColors.success;
    }
  }
  if (semanticColor === "status" || semanticColor === "result") {
    if (/RESOLVED|ACCEPTED AS NOTED|IN PROGRESS/.test(normalized)) {
      return reportColors.info;
    }
    if (normalized === "OPEN") {
      return {
        fill: "FFFEE2E2",
        text: "FFC2410C",
        border: "FFFED7AA",
      };
    }
    if (/CLOSED|PASS|APPROVED|ACCEPTED|ISSUED|COMPLIANT|VERIFIED|COMPLETED/.test(normalized)) {
      return reportColors.success;
    }
    if (/PENDING|UNDER REVIEW|HOLD|DRAFT/.test(normalized)) {
      return reportColors.warning;
    }
    if (/REJECTED|FAIL|OPEN|NON COMPLIANT|OVERDUE/.test(normalized)) {
      return reportColors.danger;
    }
  }
  return undefined;
};

const styleSemanticCell = (
  cell: ExcelJS.Cell,
  semanticColor: PrintableReportSemanticColor | undefined,
  value: unknown,
) => {
  const colors = getSemanticColor(semanticColor, value);
  if (!colors) return;
  cell.font = { ...cell.font, bold: true, color: { argb: colors.text } };
  if (colors.fill) {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: colors.fill },
    };
  }
  if (colors.border) {
    cell.border = {
      top: { style: "thin", color: { argb: colors.border } },
      bottom: { style: "thin", color: { argb: colors.border } },
      left: { style: "thin", color: { argb: colors.border } },
      right: { style: "thin", color: { argb: colors.border } },
    };
  }
};

const styleTitle = (cell: ExcelJS.Cell, size = 14) => {
  cell.font = { bold: true, size, color: { argb: reportColors.navy } };
  cell.alignment = { vertical: "middle", horizontal: "left" };
};

const styleSection = (cell: ExcelJS.Cell) => {
  cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
  cell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: reportColors.navy },
  };
  cell.border = {
    ...thinBorder,
    left: { style: "medium", color: { argb: reportColors.orange } },
  };
  cell.alignment = { vertical: "middle" };
};

const thinBorder: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FFD1D5DB" } },
  bottom: { style: "thin", color: { argb: "FFD1D5DB" } },
  left: { style: "thin", color: { argb: "FFD1D5DB" } },
  right: { style: "thin", color: { argb: "FFD1D5DB" } },
};

const addPrintSetup = (
  worksheet: ExcelJS.Worksheet,
  orientation: "portrait" | "landscape" = "portrait",
) => {
  worksheet.pageSetup = {
    paperSize: 9,
    orientation,
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    horizontalCentered: true,
    margins: {
      left: 0.3,
      right: 0.3,
      top: 0.5,
      bottom: 0.5,
      header: 0.2,
      footer: 0.2,
    },
  };
  worksheet.headerFooter.oddFooter = "&LJQMS&CPage &P of &N&RConfidential";
  worksheet.views = [{ state: "frozen", ySplit: 5 }];
};

const addTableWorksheet = (
  workbook: ExcelJS.Workbook,
  table: PrintableReportTable,
  record: object | undefined,
  companyName: string,
  projectName: string,
) => {
  const worksheet = workbook.addWorksheet(safeSheetName(table.title));
  const rows = record
    ? getPathValue(record, table.path)
    : undefined;
  const dataRows = Array.isArray(rows) ? rows : [];
  const columns = table.columns.length
    ? table.columns
    : [{ key: "description", label: "Description" }];

  worksheet.columns = columns.map((column) => ({
    key: column.key,
    width: Math.min(42, Math.max(16, column.label.length + 2)),
  }));
  worksheet.mergeCells(1, 1, 1, columns.length);
  worksheet.getCell(1, 1).value = table.title;
  styleTitle(worksheet.getCell(1, 1), 13);
  worksheet.getRow(1).height = 28;
  worksheet.mergeCells(2, 1, 2, columns.length);
  worksheet.getCell(2, 1).value = `${companyName}  |  ${projectName}`;
  worksheet.getCell(2, 1).font = { italic: true, color: { argb: "FF475569" } };
  worksheet.getRow(3).values = columns.map((column) => column.label);
  const heading = worksheet.getRow(3);
  heading.font = { bold: true, color: { argb: reportColors.navy } };
  heading.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFF1F5F9" },
  };
  heading.border = thinBorder;
  heading.alignment = { vertical: "middle", wrapText: true };

  if (dataRows.length > 0) {
    dataRows.forEach((row) => {
      worksheet.addRow(
        columns.map((column) =>
          toCellValue(getPathValue(row, column.key)),
        ),
      );
    });
  } else {
    for (let index = 0; index < 5; index += 1) {
      worksheet.addRow(columns.map(() => ""));
    }
  }

  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber >= 3) {
      row.eachCell({ includeEmpty: true }, (cell) => {
        cell.border = thinBorder;
        if (rowNumber > 3 && rowNumber % 2 === 0) {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFF8FAFC" },
          };
        }
      });
    }
  });
  addPrintSetup(worksheet, "landscape");
};

const getFieldValue = (
  field: PrintableReportField,
  record: object | undefined,
) => (field.getValue ? field.getValue(record) : record ? getPathValue(record, field.path) : undefined);

const estimateRowHeight = (value: unknown, width: number) => {
  const text = String(toCellValue(value));
  const lines = text.split(/\r?\n/).reduce(
    (total, line) => total + Math.max(1, Math.ceil(line.length / Math.max(12, width * 1.1))),
    0,
  );
  return Math.min(180, Math.max(22, lines * 14));
};

const styleFormValue = (
  cell: ExcelJS.Cell,
  isBlank: boolean,
) => {
  cell.border = thinBorder;
  cell.alignment = { vertical: "middle", wrapText: true };
  if (isBlank) {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFFFFDF2" },
    };
  }
};

const getFormTableRows = (
  table: PrintableReportTable,
  record: object | undefined,
) => {
  if (table.getRows) return table.getRows(record);
  if (!record) return table.defaultRows || [];
  const rows = getPathValue(record, table.path);
  return Array.isArray(rows) ? rows : [];
};

const getExcelImageData = async (source: string) => {
  let blob: Blob;
  if (source.startsWith("data:image/")) {
    const response = await fetch(source);
    blob = await response.blob();
  } else {
    const response = await fetch(source);
    if (!response.ok) {
      throw new Error(`Unable to load report image (HTTP ${response.status}).`);
    }
    blob = await response.blob();
  }

  const contentType = blob.type.toLowerCase();
  const extension: ExcelJS.Image["extension"] | undefined =
    contentType === "image/png"
      ? "png"
      : contentType === "image/jpeg" || contentType === "image/jpg"
        ? "jpeg"
        : contentType === "image/gif"
          ? "gif"
          : undefined;
  if (!extension) {
    throw new Error(`Unsupported report image type: ${contentType || "unknown"}.`);
  }

  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return {
    base64: `data:${contentType};base64,${btoa(binary)}`,
    extension,
  };
};

const addFormPage = (
  worksheet: ExcelJS.Worksheet,
  options: PrintableExcelReportOptions,
  sections: PrintableReportSection[],
  imageIds: Map<string, number>,
) => {
  const columnCount = Math.max(
    4,
    ...sections.flatMap((section) =>
      (section.tables || []).map((table) => table.columns.length),
    ),
  );
  const standardWidths = [24, 34, 24, 34];
  const mirWidths = [6, 34, 15, 11, 11, 11, 11, 9, 24];
  worksheet.columns = Array.from({ length: columnCount }, (_, index) => ({
    width:
      columnCount === 9
        ? mirWidths[index] || 14
        : standardWidths[index] || 18,
  }));

  let currentRow = 1;
  const addMergedHeaderRow = (
    value: string,
    options: { size?: number; bold?: boolean; color?: string; fill?: string } = {},
  ) => {
    worksheet.mergeCells(currentRow, 1, currentRow, columnCount);
    const cell = worksheet.getCell(currentRow, 1);
    cell.value = value;
    cell.font = {
      bold: options.bold ?? false,
      size: options.size || 9,
      color: { argb: options.color || "FF334155" },
    };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    if (options.fill) {
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: options.fill },
      };
    }
    cell.border = thinBorder;
    worksheet.getRow(currentRow).height = options.size && options.size > 12 ? 30 : 20;
    currentRow += 1;
  };

  addMergedHeaderRow(options.companyName || "Company", {
    bold: true,
    size: 10,
  });
  addMergedHeaderRow(options.reportTitle.toUpperCase(), {
    bold: true,
    size: 15,
    color:
      typeof options.formLayout?.titleColor === "function"
        ? options.formLayout.titleColor(options.record)
        : options.formLayout?.titleColor || reportColors.navy,
  });
  const projectLabel = options.projectCode
    ? `${options.projectName || "Project"} (${options.projectCode})`
    : options.projectName || "Project";
  addMergedHeaderRow(`PROJECT: ${projectLabel}`, {
    bold: true,
    size: 9,
    color: reportColors.orange,
  });
  const subtitles =
    typeof options.formLayout?.subtitles === "function"
      ? options.formLayout.subtitles(options.projectName, options.projectCode)
      : options.formLayout?.subtitles || [];
  subtitles.forEach((subtitle) => {
    addMergedHeaderRow(subtitle, { size: 8, color: "FF475569" });
  });

  const headerFields = options.formLayout?.headerFields || [];
  for (let index = 0; index < headerFields.length; index += 2) {
    const first = headerFields[index];
    const second = headerFields[index + 1];
    const row = worksheet.getRow(currentRow);
    const firstValue =
      options.record === undefined
        ? first.blankValue || ""
        : toCellValue(getFieldValue(first, options.record));
    const secondValue =
      options.record === undefined || !second
        ? second?.blankValue || ""
        : toCellValue(getFieldValue(second, options.record));
    row.values = [
      first.label,
      firstValue,
      second?.label || "",
      secondValue,
    ];
    row.height = Math.max(
      estimateRowHeight(firstValue, standardWidths[1]),
      second ? estimateRowHeight(secondValue, standardWidths[3]) : 22,
    );
    row.eachCell({ includeEmpty: true }, (cell, columnNumber) => {
      cell.border = thinBorder;
      cell.alignment = { vertical: "middle", wrapText: true };
      if (columnNumber === 1 || columnNumber === 3) {
        cell.font = { bold: true, color: { argb: "FF334155" } };
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFF1F5F9" },
        };
      } else {
        styleFormValue(cell, options.record === undefined);
        const field = columnNumber === 2 ? first : second;
        if (field) {
          styleSemanticCell(
            cell,
            field.semanticColor,
            columnNumber === 2 ? firstValue : secondValue,
          );
        }
      }
    });
    currentRow += 1;
  }
  currentRow += 1;

  sections.forEach((section) => {
    if (section.showTitle !== false) {
      worksheet.mergeCells(currentRow, 1, currentRow, columnCount);
      const titleCell = worksheet.getCell(currentRow, 1);
      titleCell.value = section.title.toUpperCase();
      titleCell.font = { bold: true, size: 9, color: { argb: "FFFFFFFF" } };
      titleCell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF0F172A" },
      };
      titleCell.border = {
        ...thinBorder,
        left: { style: "medium", color: { argb: "FFEA580C" } },
      };
      titleCell.alignment = { vertical: "middle", wrapText: true };
      worksheet.getRow(currentRow).height = 23;
      currentRow += 1;
    }

    const sectionFields = section.fields || [];
    for (let index = 0; index < sectionFields.length; ) {
      const field = sectionFields[index];
      if (field.fullWidth) {
        worksheet.mergeCells(currentRow, 1, currentRow, columnCount);
        const labelCell = worksheet.getCell(currentRow, 1);
        labelCell.value = field.label.toUpperCase();
        labelCell.font = { bold: true, size: 8, color: { argb: "FF334155" } };
        labelCell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFF1F5F9" },
        };
        labelCell.border = thinBorder;
        labelCell.alignment = { vertical: "middle", wrapText: true };
        currentRow += 1;

        worksheet.mergeCells(currentRow, 1, currentRow, columnCount);
        const valueCell = worksheet.getCell(currentRow, 1);
        const value =
          options.record === undefined
            ? field.blankValue || ""
            : toCellValue(getFieldValue(field, options.record));
        valueCell.value = value;
        valueCell.border = thinBorder;
        valueCell.alignment = { vertical: "top", wrapText: true };
        styleSemanticCell(valueCell, field.semanticColor, value);
        if (options.record === undefined) {
          valueCell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFFFFDF2" },
          };
        }
        worksheet.getRow(currentRow).height = estimateRowHeight(
          value,
          worksheet.columns.reduce(
            (total, column) => total + Number(column.width || 0),
            0,
          ),
        );
        currentRow += 1;
        index += 1;
        continue;
      }

      const nextField = sectionFields[index + 1];
      const row = worksheet.getRow(currentRow);
      const firstValue =
        options.record === undefined
          ? field.blankValue || ""
          : toCellValue(getFieldValue(field, options.record));
      const secondValue =
        options.record === undefined || !nextField
          ? nextField?.blankValue || ""
          : toCellValue(getFieldValue(nextField, options.record));
      row.values = [
        field.label,
        firstValue,
        nextField?.label || "",
        secondValue,
      ];
      row.height = Math.max(
        estimateRowHeight(firstValue, standardWidths[1]),
        nextField ? estimateRowHeight(secondValue, standardWidths[3]) : 22,
      );
      row.eachCell({ includeEmpty: true }, (cell, columnNumber) => {
        cell.border = thinBorder;
        cell.alignment = { vertical: "middle", wrapText: true };
        if (columnNumber === 1 || columnNumber === 3) {
          cell.font = { bold: true, size: 8, color: { argb: "FF334155" } };
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFF1F5F9" },
          };
        } else {
          styleFormValue(cell, options.record === undefined);
          const field = columnNumber === 2 ? sectionFields[index] : sectionFields[index + 1];
          if (field) {
            styleSemanticCell(
              cell,
              field.semanticColor,
              columnNumber === 2 ? firstValue : secondValue,
            );
          }
        }
      });
      currentRow += 1;
      index += nextField ? 2 : 1;
    }

    (section.tables || []).forEach((table) => {
      if (table.title && table.title !== section.title) {
        worksheet.mergeCells(currentRow, 1, currentRow, table.columns.length);
        const tableTitle = worksheet.getCell(currentRow, 1);
        tableTitle.value = table.title;
        tableTitle.font = { bold: true, size: 8, color: { argb: "FF334155" } };
        tableTitle.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFE2E8F0" },
        };
        tableTitle.border = thinBorder;
        currentRow += 1;
      }

      const heading = worksheet.getRow(currentRow);
      heading.values = table.columns.map((column) => column.label);
      heading.height = 28;
      heading.eachCell({ includeEmpty: true }, (cell) => {
        cell.font = { bold: true, size: 8, color: { argb: reportColors.navy } };
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFF1F5F9" },
        };
        cell.border = thinBorder;
        cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
      });
      currentRow += 1;

      const dataRows = getFormTableRows(table, options.record);
      if (dataRows.length > 0) {
        dataRows.forEach((dataRow, rowIndex) => {
          const row = worksheet.getRow(currentRow);
          const imageSource = table.imageColumnKey
            ? dataRow[table.imageColumnKey]
            : undefined;
          const imageId =
            typeof imageSource === "string"
              ? imageIds.get(imageSource)
              : undefined;
          row.values = table.columns.map((column) => {
            if (column.key === table.imageColumnKey && imageId !== undefined) {
              return "";
            }
            const value = dataRow[column.key];
            if (
              value !== undefined ||
              !["#", "no", "itemNumber"].includes(column.key)
            ) {
              return toCellValue(value);
            }
            return rowIndex + 1;
          });
          row.height = Math.max(
            26,
            ...table.columns.map((column, columnIndex) =>
              estimateRowHeight(
                dataRow[column.key],
                Number(worksheet.columns[columnIndex]?.width || 18),
              ),
            ),
            ...(table.imageColumnKey ? [table.imageRowHeight || 120] : []),
          );
          row.eachCell({ includeEmpty: true }, (cell, columnNumber) => {
            cell.border = thinBorder;
            cell.alignment = { vertical: "top", wrapText: true };
            const column = table.columns[columnNumber - 1];
            if (column) {
              styleSemanticCell(
                cell,
                column.semanticColor,
                dataRow[column.key],
              );
            }
          });
          if (imageId !== undefined && table.imageColumnKey) {
            const imageColumn = table.columns.findIndex(
              (column) => column.key === table.imageColumnKey,
            );
            worksheet.addImage(imageId, {
              tl: { col: imageColumn, row: currentRow - 1 },
              ext: { width: 160, height: 100 },
            });
          }
          currentRow += 1;
        });
      } else if (table.emptyMessage && options.record) {
        worksheet.mergeCells(
          currentRow,
          1,
          currentRow,
          table.columns.length,
        );
        const emptyCell = worksheet.getCell(currentRow, 1);
        emptyCell.value = table.emptyMessage;
        emptyCell.font = { italic: true, color: { argb: "FF64748B" } };
        emptyCell.alignment = { horizontal: "center", wrapText: true };
        emptyCell.border = thinBorder;
        worksheet.getRow(currentRow).height = 30;
        currentRow += 1;
      } else {
        const blankRows = Math.max(
          table.blankRows ?? 0,
          table.defaultRows?.length || 0,
        ) || 4;
        for (let index = 0; index < blankRows; index += 1) {
          const defaults = table.defaultRows?.[index];
          const row = worksheet.getRow(currentRow);
          row.values = table.columns.map((column, columnIndex) => {
            const value = defaults?.[column.key];
            if (
              value !== undefined ||
              !["#", "no", "itemNumber"].includes(column.key)
            ) {
              return toCellValue(value);
            }
            return index + 1;
          });
          row.height = table.imageColumnKey
            ? table.imageRowHeight || 120
            : 24;
          row.eachCell({ includeEmpty: true }, (cell) => {
            cell.border = thinBorder;
            cell.alignment = { vertical: "middle", wrapText: true };
            if (!table.defaultRows?.[index]) {
              styleFormValue(cell, true);
            }
          });
          currentRow += 1;
        }
      }
      currentRow += 1;
    });
    currentRow += 1;
  });

  const signatories = options.signatories || [];
  if (signatories.length > 0) {
    worksheet.mergeCells(currentRow, 1, currentRow, columnCount);
    const signoffTitle = worksheet.getCell(currentRow, 1);
    signoffTitle.value = "SIGNATORY ASSIGNMENTS — SIGNATURES REQUIRED";
    styleSection(signoffTitle);
    worksheet.getRow(currentRow).height = 22;
    currentRow += 1;

    signatories.forEach((signatory) => {
      worksheet.mergeCells(currentRow, 1, currentRow, columnCount);
      const cell = worksheet.getCell(currentRow, 1);
      cell.value = `${signatory.role}: ${signatory.name || "________________"}    Signature: __________________    Date: __________`;
      cell.font = { size: 8, color: { argb: "FF334155" } };
      cell.alignment = { vertical: "middle", wrapText: true };
      cell.border = thinBorder;
      worksheet.getRow(currentRow).height = 24;
      currentRow += 1;
    });
    currentRow += 1;
  }

  const footer = options.formLayout?.footer || "CONFIDENTIAL QUALITY RECORD";
  worksheet.headerFooter.oddFooter =
    `&L${footer}&CPage &P of &N&R${options.reportNumber}`;
  worksheet.pageSetup = {
    paperSize: 9,
    orientation: options.formLayout?.orientation || "portrait",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: options.formLayout?.fitToSinglePage ? 1 : 0,
    margins: {
      left: 0.3,
      right: 0.3,
      top: 0.45,
      bottom: 0.45,
      header: 0.2,
      footer: 0.2,
    },
  };
  worksheet.views = [{ state: "frozen", ySplit: 3 }];
};

const addFormPages = (
  workbook: ExcelJS.Workbook,
  options: PrintableExcelReportOptions,
): Promise<void> => {
  const pages = new Map<string, PrintableReportSection[]>();
  const imageIds = new Map<string, number>();
  options.sections.forEach((section) => {
    const pageName = section.pageName || "Report";
    const pageSections = pages.get(pageName) || [];
    pageSections.push(section);
    pages.set(pageName, pageSections);
  });

  return (async () => {
    const tables = options.sections.flatMap((section) => section.tables || []);
    for (const table of tables) {
      if (!table.imageColumnKey) continue;
      const rows = getFormTableRows(table, options.record);
      for (const row of rows) {
        const source = row[table.imageColumnKey];
        if (typeof source !== "string" || imageIds.has(source)) continue;
        const imageData = await getExcelImageData(source);
        imageIds.set(source, workbook.addImage(imageData));
      }
    }

    pages.forEach((sections, pageName) => {
      const worksheet = workbook.addWorksheet(safeSheetName(pageName));
      addFormPage(worksheet, options, sections, imageIds);
    });
  })();
};

export interface SiteCommentsExcelOptions {
  fileName: string;
  reportNumber: string;
  companyName: string;
  companyAddress?: string;
  companyEmail?: string;
  companyPhone?: string;
  companyLogoUrl?: string;
  projectName: string;
  record?: object;
  signatories?: PrintableReportSignatory[];
}

const formatReportDate = (value: unknown) => {
  if (value === undefined || value === null || value === "") return "—";
  const date = value instanceof Date ? value : new Date(value as string | number);
  return Number.isNaN(date.getTime())
    ? String(value)
    : new Intl.DateTimeFormat("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }).format(date);
};

const getObservationText = (value: unknown) =>
  String(toCellValue(value))
    .replace(/<br\s*\/?>/gi, "\n")
    .trim();

const splitObservationLines = (value: unknown) => {
  const lines = getObservationText(value)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const alreadyNumbered =
    lines.length > 1 &&
    lines.every((line) => /^(\d+[\.)]|[a-zA-Z][\.)]|[-•*])\s*/.test(line));
  return alreadyNumbered
    ? lines
    : lines.map((line, index) => (lines.length > 1 ? `${index + 1}. ${line}` : line));
};

const setCellFill = (cell: ExcelJS.Cell, color: string) => {
  cell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: color },
  };
};

const setMergedCell = (
  worksheet: ExcelJS.Worksheet,
  firstRow: number,
  firstColumn: number,
  lastRow: number,
  lastColumn: number,
  value: ExcelJS.CellValue,
  style: Partial<ExcelJS.Style> = {},
) => {
  if (firstRow !== lastRow || firstColumn !== lastColumn) {
    worksheet.mergeCells(firstRow, firstColumn, lastRow, lastColumn);
  }
  const cell = worksheet.getCell(firstRow, firstColumn);
  cell.value = value;
  cell.style = { ...cell.style, ...style };
  return cell;
};

const addSiteCommentsWorkbookPage = async (
  workbook: ExcelJS.Workbook,
  options: SiteCommentsExcelOptions,
) => {
  const worksheet = workbook.addWorksheet("Site Comments");
  const widths = [
    5,
    ...Array(4).fill(5.5),
    ...Array(12).fill(58 / 12),
    ...Array(3).fill(5),
  ];
  worksheet.columns = widths.map((width) => ({ width }));
  worksheet.properties.defaultRowHeight = 16;

  const report = options.record;
  const observationsValue = report
    ? getPathValue(report, "observations")
    : undefined;
  const observations = Array.isArray(observationsValue)
    ? observationsValue
    : [];
  const inspectionDate = formatReportDate(
    report
      ? getPathValue(report, "inspectionDate") ||
          getPathValue(report, "createdAt")
      : undefined,
  );
  const reportNumber = report
    ? String(getPathValue(report, "reportNumber") || options.reportNumber)
    : options.reportNumber;
  const pendingCount = observations.filter((observation) => {
    const status = getPathValue(observation, "status");
    return status !== "CLOSED" && status !== "Compliant" && status !== "RECTIFIED";
  }).length;
  const overallStatus = report
    ? pendingCount === 0
      ? "ALL CLOSED"
      : `${pendingCount} ACTION(S) PENDING`
    : "";
  const projectName = options.projectName || "Site Construction Operations";

  for (let rowNumber = 1; rowNumber <= 4; rowNumber += 1) {
    worksheet.getRow(rowNumber).height = 17;
  }

  const headerStyle: Partial<ExcelJS.Style> = {
    border: thinBorder,
    alignment: { vertical: "middle", horizontal: "center", wrapText: true },
  };
  const brandLogoCell = setMergedCell(
    worksheet,
    1,
    1,
    2,
    4,
    options.companyLogoUrl ? "" : options.companyName.toUpperCase(),
    {
      ...headerStyle,
      font: {
        bold: true,
        size: options.companyLogoUrl ? 9 : 10,
        color: { argb: reportColors.navy },
      },
    },
  );
  setMergedCell(
    worksheet,
    3,
    1,
    3,
    4,
    options.companyLogoUrl ? options.companyName.toUpperCase() : options.companyAddress || "",
    {
      ...headerStyle,
      font: {
        bold: true,
        size: options.companyLogoUrl ? 8 : 7,
        color: { argb: reportColors.navy },
      },
    },
  );
  const companyContact = [options.companyAddress, options.companyEmail, options.companyPhone]
    .filter(Boolean)
    .join(" | ");
  setMergedCell(
    worksheet,
    4,
    1,
    4,
    4,
    options.companyLogoUrl
      ? companyContact
      : [options.companyEmail, options.companyPhone].filter(Boolean).join(" | "),
    {
      ...headerStyle,
      font: { size: 7, color: { argb: "FF64748B" } },
    },
  );
  setMergedCell(
    worksheet,
    1,
    5,
    2,
    15,
    "SITE COMMENTS & FIELD OBSERVATIONS REPORT",
    {
      ...headerStyle,
      font: { bold: true, size: 13, color: { argb: reportColors.navy } },
    },
  );
  setMergedCell(
    worksheet,
    3,
    5,
    3,
    15,
    `PROJECT: ${projectName}`,
    {
      ...headerStyle,
      font: { bold: true, size: 9, color: { argb: reportColors.orange } },
    },
  );
  setMergedCell(
    worksheet,
    4,
    5,
    4,
    15,
    "ISO 9001:2015 Clause 8.5 & 8.7 Nonconformity Identification",
    {
      ...headerStyle,
      font: { size: 8, color: { argb: "FF475569" } },
    },
  );
  const docRefCell = setMergedCell(
    worksheet,
    1,
    16,
    1,
    20,
    {
      richText: [
        { text: "Doc Ref: ", font: { bold: true, color: { argb: "FF334155" } } },
        { text: reportNumber, font: { bold: true, color: { argb: reportColors.orange } } },
      ],
    },
    { ...headerStyle, alignment: { vertical: "middle", horizontal: "left", wrapText: true } },
  );
  setMergedCell(
    worksheet,
    2,
    16,
    2,
    20,
    {
      richText: [
        { text: "Date: ", font: { bold: true, color: { argb: "FF334155" } } },
        { text: inspectionDate, font: { color: { argb: "FF334155" } } },
      ],
    },
    {
      ...headerStyle,
      font: { size: 8, color: { argb: "FF334155" } },
      alignment: { vertical: "middle", horizontal: "left", wrapText: true },
    },
  );
  setMergedCell(
    worksheet,
    3,
    16,
    4,
    17,
    "Status:",
    {
      ...headerStyle,
      font: { bold: true, size: 8, color: { argb: "FF334155" } },
      alignment: { vertical: "middle", horizontal: "left", wrapText: true },
    },
  );
  const statusCell = setMergedCell(
    worksheet,
    3,
    18,
    4,
    20,
    overallStatus,
    {
      ...headerStyle,
      font: {
        bold: true,
        size: 8,
        color: {
          argb: pendingCount === 0 ? reportColors.success.text : reportColors.warning.text,
        },
      },
      alignment: { vertical: "middle", horizontal: "center", wrapText: true },
    },
  );
  if (report) {
    setCellFill(
      statusCell,
      pendingCount === 0 ? reportColors.success.fill : reportColors.warning.fill,
    );
  }

  if (options.companyLogoUrl) {
    const imageData = await getExcelImageData(options.companyLogoUrl);
    const imageId = workbook.addImage(imageData);
    worksheet.addImage(imageId, {
      tl: { col: 0.6, row: 0.08 },
      ext: { width: 120, height: 34 },
    });
  }

  let currentRow = 5;
  const addSectionTitle = (title: string) => {
    const cell = setMergedCell(
      worksheet,
      currentRow,
      1,
      currentRow,
      20,
      title,
      {
        font: { bold: true, size: 8, color: { argb: "FFFFFFFF" } },
        fill: {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: reportColors.navy },
        },
        border: {
          ...thinBorder,
          left: { style: "medium", color: { argb: reportColors.orange } },
        },
        alignment: { vertical: "middle", wrapText: true },
      },
    );
    setCellFill(cell, reportColors.navy);
    worksheet.getRow(currentRow).height = 20;
    currentRow += 1;
  };

  const addGridRow = (
    firstLabel: string,
    firstValue: string,
    secondLabel: string,
    secondValue: string,
  ) => {
    const values: Array<[number, number, string, boolean]> = [
      [1, 4, firstLabel, true],
      [5, 10, firstValue, false],
      [11, 14, secondLabel, true],
      [15, 20, secondValue, false],
    ];
    values.forEach(([firstColumn, lastColumn, value, isLabel]) => {
      const cell = setMergedCell(
        worksheet,
        currentRow,
        firstColumn,
        currentRow,
        lastColumn,
        value,
        {
          border: thinBorder,
          font: {
            bold: isLabel,
            size: 8,
            color: { argb: isLabel ? "FF334155" : "FF0F172A" },
          },
          alignment: {
            vertical: "middle",
            horizontal: "left",
            wrapText: true,
            indent: 1,
          },
        },
      );
      if (isLabel) setCellFill(cell, "FFF1F5F9");
    });
    worksheet.getRow(currentRow).height = 22;
    currentRow += 1;
  };

  addSectionTitle("1.0 GENERAL REPORT PARAMETERS & AUDIT CONTEXT");
  addGridRow(
    "Project Name:",
    projectName,
    "Inspection Date:",
    report ? formatReportDate(getPathValue(report, "inspectionDate")) : "",
  );
  addGridRow(
    "RAISED BY:",
    report
      ? String(getPathValue(report, "raisedByName") || "All Site Levels / Structural Zones")
      : "",
    "WEATHER / ENVIRONMENT:",
    report ? String(getPathValue(report, "weatherConditions") || "Clear / Dry") : "",
  );
  currentRow += 1;

  addSectionTitle(
    `2.0 QUALITY OBSERVATIONS & CORRECTIVE DIRECTIVES (${observations.length} OBSERVATIONS)`,
  );
  const tableHeader = worksheet.getRow(currentRow);
  const tableHeadings: Array<[number, number, string, "left" | "center"]> = [
    [1, 1, "#", "center"],
    [2, 5, "LOCATION & TRADE", "left"],
    [6, 17, "OBSERVED CONDITION, DIRECTIVE & ACTION", "left"],
    [18, 20, "SEVERITY / STATUS", "center"],
  ];
  tableHeadings.forEach(([firstColumn, lastColumn, label, horizontal]) => {
    const cell = setMergedCell(
      worksheet,
      currentRow,
      firstColumn,
      currentRow,
      lastColumn,
      label,
      {
        font: { bold: true, size: 8, color: { argb: reportColors.navy } },
        fill: {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFF1F5F9" },
        },
        border: thinBorder,
        alignment: { vertical: "middle", horizontal, wrapText: true },
      },
    );
    setCellFill(cell, "FFF1F5F9");
  });
  tableHeader.height = 26;
  currentRow += 1;

  const addObservation = (observation: object, index: number) => {
    const status = String(getPathValue(observation, "status") || "OPEN");
    const normalizedStatus = status.toUpperCase();
    const isClosed =
      normalizedStatus === "CLOSED" ||
      normalizedStatus === "COMPLIANT" ||
      normalizedStatus === "RECTIFIED";
    const severity = String(getPathValue(observation, "severity") || "MEDIUM");
    const normalizedSeverity = severity.toUpperCase();
    const severityColors =
      normalizedSeverity === "CRITICAL"
        ? reportColors.danger
        : normalizedSeverity === "HIGH"
          ? reportColors.warning
          : reportColors.success;
    const rowStart = currentRow;
    const condition = splitObservationLines(
      getPathValue(observation, "comments") ||
        getPathValue(observation, "observationText") ||
        getPathValue(observation, "fieldObservation") ||
        "—",
    );
    const directive = splitObservationLines(
      getPathValue(observation, "correctiveDirective") ||
        "Rectify per approved engineering specifications.",
    );
    const assignedTo = String(
      getPathValue(observation, "assignedTo") ||
        getPathValue(observation, "assignedSubcontractor") ||
        "Contractor",
    );
    const dueDate = getPathValue(observation, "dueDate");
    const detailTextLength =
      condition.reduce((total, line) => total + line.length, 0) +
      directive.reduce((total, line) => total + line.length, 0) +
      assignedTo.length +
      (dueDate ? 30 : 20);
    const locationLines = [
      getPathValue(observation, "levelName") || "Site Area",
      getPathValue(observation, "structuralElement"),
      getPathValue(observation, "gridLocation")
        ? `Grid: ${String(getPathValue(observation, "gridLocation"))}`
        : undefined,
      `Trade: ${String(
        getPathValue(observation, "tradeName") ||
          getPathValue(observation, "trade") ||
          "Civil",
      )}`,
    ].filter(Boolean);
    const locationLineCount = locationLines.reduce<number>(
      (total, line) => total + Math.max(1, Math.ceil(String(line).length / 24)),
      0,
    );
    const detailLineCount = Math.max(4, Math.ceil(detailTextLength / 72) + 2);
    const rowHeight = Math.min(
      180,
      Math.max(52, locationLineCount * 11, detailLineCount * 10),
    );
    worksheet.getRow(currentRow).height = rowHeight / 2;
    worksheet.getRow(currentRow + 1).height = rowHeight / 2;

    const rowBorder = {
      top: { style: "thin" as const, color: { argb: "FFE2E8F0" } },
      bottom: { style: "thin" as const, color: { argb: "FFE2E8F0" } },
      left: { style: "thin" as const, color: { argb: "FFE2E8F0" } },
      right: { style: "thin" as const, color: { argb: "FFE2E8F0" } },
    };
    const numberCell = setMergedCell(
      worksheet,
      rowStart,
      1,
      rowStart + 1,
      1,
      index + 1,
      {
        border: rowBorder,
        font: { bold: true, size: 8, color: { argb: "FF64748B" } },
        alignment: { vertical: "middle", horizontal: "center", wrapText: true },
      },
    );
    const locationRuns: ExcelJS.RichText[] = [];
    locationRuns.push({
      text: String(locationLines[0] || "Site Area"),
      font: { bold: true, color: { argb: reportColors.navy } },
    });
    if (locationLines[1]) {
      locationRuns.push({
        text: `\n${String(locationLines[1])}`,
        font: { bold: true, color: { argb: reportColors.orange } },
      });
    }
    if (locationLines[2]) {
      locationRuns.push({
        text: `\n${String(locationLines[2])}`,
        font: { color: { argb: "FF64748B" } },
      });
    }
    locationRuns.push({
      text: `\n${String(locationLines[3])}`,
      font: { color: { argb: "FF475569" } },
    });
    const locationCell = setMergedCell(
      worksheet,
      rowStart,
      2,
      rowStart + 1,
      5,
      { richText: locationRuns },
      {
        border: rowBorder,
        font: { size: 8, color: { argb: "FF0F172A" } },
        alignment: { vertical: "middle", horizontal: "left", wrapText: true, indent: 1 },
      },
    );
    const detailRuns: ExcelJS.RichText[] = [
      {
        text: "OBSERVED CONDITION:\n",
        font: { bold: true, size: 7, color: { argb: "FF991B1B" } },
      },
      {
        text: `${condition.join("\n") || "—"}\n`,
        font: { size: 8, color: { argb: "FF0F172A" } },
      },
      {
        text: "CORRECTIVE DIRECTIVE:\n",
        font: { bold: true, size: 7, color: { argb: "FF15803D" } },
      },
      {
        text: `${directive.join("\n") || "—"}\n`,
        font: { size: 8, color: { argb: "FF166534" } },
      },
      {
        text: "Assigned To: ",
        font: { size: 7, color: { argb: "FF64748B" } },
      },
      {
        text: assignedTo,
        font: { bold: true, size: 7, color: { argb: "FF334155" } },
      },
      ...(dueDate
        ? [
            {
              text: ` | Target Due: ${formatReportDate(dueDate)}`,
              font: { size: 7, color: { argb: "FF64748B" } },
            },
          ]
        : []),
    ];
    const detailCell = setMergedCell(
      worksheet,
      rowStart,
      6,
      rowStart + 1,
      17,
      { richText: detailRuns },
      {
        border: rowBorder,
        font: { size: 8, color: { argb: "FF0F172A" } },
        alignment: { vertical: "middle", horizontal: "left", wrapText: true, indent: 1 },
      },
    );
    const statusCell = setMergedCell(
      worksheet,
      rowStart,
      18,
      rowStart,
      20,
      status,
      {
        border: rowBorder,
        font: {
          bold: true,
          size: 7,
          color: { argb: isClosed ? reportColors.success.text : reportColors.warning.text },
        },
        alignment: { vertical: "middle", horizontal: "center", wrapText: true },
      },
    );
    const severityCell = setMergedCell(
      worksheet,
      rowStart + 1,
      18,
      rowStart + 1,
      20,
      severity,
      {
        border: rowBorder,
        font: { bold: true, size: 7, color: { argb: severityColors.text } },
        alignment: { vertical: "middle", horizontal: "center", wrapText: true },
      },
    );
    setCellFill(statusCell, isClosed ? reportColors.success.fill : reportColors.warning.fill);
    setCellFill(severityCell, severityColors.fill);
    [numberCell, locationCell, detailCell].forEach((cell) => {
      cell.border = rowBorder;
    });
    currentRow += 2;
  };

  if (report && observations.length === 0) {
    setMergedCell(
      worksheet,
      currentRow,
      1,
      currentRow,
      20,
      "No observations logged in this report.",
      {
        border: thinBorder,
        font: { italic: true, size: 8, color: { argb: "FF64748B" } },
        alignment: { vertical: "middle", horizontal: "center", wrapText: true },
      },
    );
    worksheet.getRow(currentRow).height = 30;
    currentRow += 1;
  } else {
    const blankCount = report ? observations.length : 3;
    for (let index = 0; index < blankCount; index += 1) {
      if (report) {
        addObservation(observations[index] as object, index);
        continue;
      }
      const rowStart = currentRow;
      worksheet.getRow(rowStart).height = 26;
      worksheet.getRow(rowStart + 1).height = 26;
      const rowBorder = {
        top: { style: "thin" as const, color: { argb: "FFE2E8F0" } },
        bottom: { style: "thin" as const, color: { argb: "FFE2E8F0" } },
        left: { style: "thin" as const, color: { argb: "FFE2E8F0" } },
        right: { style: "thin" as const, color: { argb: "FFE2E8F0" } },
      };
      [[1, 1], [2, 5], [6, 17]].forEach(([firstColumn, lastColumn]) => {
        setMergedCell(
          worksheet,
          rowStart,
          firstColumn,
          rowStart + 1,
          lastColumn,
          "",
          { border: rowBorder, alignment: { vertical: "middle", wrapText: true } },
        );
      });
      setMergedCell(
        worksheet,
        rowStart,
        18,
        rowStart,
        20,
        "",
        { border: rowBorder },
      );
      setMergedCell(
        worksheet,
        rowStart + 1,
        18,
        rowStart + 1,
        20,
        "",
        { border: rowBorder },
      );
      currentRow += 2;
    }
  }
  currentRow += 1;

  addSectionTitle("3.0 STATUTORY VERIFICATION & SIGN-OFF");
  const firstSignatory = options.signatories?.[0];
  const secondSignatory = options.signatories?.[1];
  const addSignatureRole = (
    firstColumn: number,
    roleEndColumn: number,
    requiredStartColumn: number,
    lastColumn: number,
    role: string,
  ) => {
    const roleCell = setMergedCell(
      worksheet,
      currentRow,
      firstColumn,
      currentRow,
      roleEndColumn,
      role,
      {
        border: thinBorder,
        font: { bold: true, size: 7, color: { argb: reportColors.orange } },
        alignment: { vertical: "middle", horizontal: "left", wrapText: true },
      },
    );
    const requiredCell = setMergedCell(
      worksheet,
      currentRow,
      requiredStartColumn,
      currentRow,
      lastColumn,
      "REQUIRED",
      {
        border: thinBorder,
        font: { bold: true, size: 6, color: { argb: "FF0D9488" } },
        fill: {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFCCFBF1" },
        },
        alignment: { vertical: "middle", horizontal: "center", wrapText: true },
      },
    );
    setCellFill(requiredCell, "FFCCFBF1");
    roleCell.border = thinBorder;
  };
  addSignatureRole(
    1,
    8,
    9,
    10,
    firstSignatory?.role || "INSPECTED BY (QA/QC LEAD)",
  );
  addSignatureRole(
    11,
    18,
    19,
    20,
    secondSignatory?.role ||
      "ACKNOWLEDGED BY (SITE ENGINEER/ CONSTRUCTION MANAGER)",
  );
  worksheet.getRow(currentRow).height = 25;
  currentRow += 1;

  const raisedBy = report
    ? String(getPathValue(report, "raisedByName") || "QA/QC Engineer")
    : "";
  const firstSignerName =
    options.signatories !== undefined
      ? firstSignatory?.name || "________________"
      : raisedBy;
  const secondSignerName =
    options.signatories !== undefined
      ? secondSignatory?.name || "________________"
      : "______________________________________";
  setMergedCell(
    worksheet,
    currentRow,
    1,
    currentRow,
    10,
    {
      richText: [
        { text: "Name: " },
        { text: firstSignerName, font: { bold: true } },
      ],
    },
    {
      border: thinBorder,
      font: { size: 8, color: { argb: "FF334155" } },
      alignment: { vertical: "middle", horizontal: "left", wrapText: true, indent: 1 },
    },
  );
  setMergedCell(
    worksheet,
    currentRow,
    11,
    currentRow,
    20,
    { richText: [{ text: "Name: " }, { text: secondSignerName }] },
    {
      border: thinBorder,
      font: { size: 8, color: { argb: "FF334155" } },
      alignment: { vertical: "middle", horizontal: "left", wrapText: true, indent: 1 },
    },
  );
  worksheet.getRow(currentRow).height = 20;
  currentRow += 1;

  const signatureLineStyle: Partial<ExcelJS.Style> = {
    border: {
      bottom: { style: "dashed", color: { argb: "FF94A3B8" } },
    },
  };
  setMergedCell(worksheet, currentRow, 1, currentRow, 10, "", signatureLineStyle);
  setMergedCell(worksheet, currentRow, 11, currentRow, 20, "", signatureLineStyle);
  worksheet.getRow(currentRow).height = 10;
  currentRow += 1;

  setMergedCell(
    worksheet,
    currentRow,
    1,
    currentRow,
    6,
    "Sign: ______________________________",
    {
      font: { size: 7, color: { argb: "FF64748B" } },
      alignment: { vertical: "middle", horizontal: "left", wrapText: true },
    },
  );
  setMergedCell(
    worksheet,
    currentRow,
    7,
    currentRow,
    10,
    `Date: ${inspectionDate}`,
    {
      font: { size: 7, color: { argb: "FF64748B" } },
      alignment: { vertical: "middle", horizontal: "left", wrapText: true },
    },
  );
  setMergedCell(
    worksheet,
    currentRow,
    11,
    currentRow,
    16,
    "Sign: ______________________________",
    {
      font: { size: 7, color: { argb: "FF64748B" } },
      alignment: { vertical: "middle", horizontal: "left", wrapText: true },
    },
  );
  setMergedCell(
    worksheet,
    currentRow,
    17,
    currentRow,
    20,
    "Date: ____ / ____ / 20___",
    {
      font: { size: 7, color: { argb: "FF64748B" } },
      alignment: { vertical: "middle", horizontal: "left", wrapText: true },
    },
  );
  worksheet.getRow(currentRow).height = 18;
  currentRow += 1;

  const footerBorder: Partial<ExcelJS.Borders> = {
    top: { style: "thin", color: { argb: "FFCBD5E1" } },
  };
  setMergedCell(
    worksheet,
    currentRow,
    1,
    currentRow,
    10,
    `CONFIDENTIAL & PROPRIETARY — ${options.companyName}`,
    {
      border: footerBorder,
      font: { size: 7, color: { argb: "FF64748B" } },
      alignment: { vertical: "middle", horizontal: "left", wrapText: true },
    },
  );
  setMergedCell(
    worksheet,
    currentRow,
    11,
    currentRow,
    20,
    `Report Ref: ${reportNumber}`,
    {
      border: footerBorder,
      font: { size: 7, color: { argb: "FF64748B" } },
      alignment: { vertical: "middle", horizontal: "right", wrapText: true },
    },
  );
  worksheet.getRow(currentRow).height = 18;

  worksheet.pageSetup = {
    paperSize: 9,
    orientation: "portrait",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 1,
    printArea: `A1:T${currentRow}`,
    horizontalCentered: true,
    margins: {
      left: 0.25,
      right: 0.25,
      top: 0.3,
      bottom: 0.3,
      header: 0.1,
      footer: 0.1,
    },
  };
  worksheet.views = [{ state: "normal" }];

  return worksheet;
};

export async function exportSiteCommentsReportExcel(
  options: SiteCommentsExcelOptions,
): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = options.companyName || "JQMS";
  workbook.subject = "Site Comments & Field Observations Report";
  workbook.title = "Site Comments & Field Observations Report";
  await addSiteCommentsWorkbookPage(workbook, options);
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${options.fileName.replace(/[\\/:*?"<>|]/g, "-")}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export async function exportPrintableReportExcel(
  options: PrintableExcelReportOptions,
): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = options.companyName || "JQMS";
  workbook.subject = options.reportTitle;
  workbook.title = options.reportTitle;

  if (options.formLayout) {
    await addFormPages(workbook, options);
    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${options.fileName.replace(/[\\/:*?"<>|]/g, "-")}.xlsx`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
    return;
  }

  const worksheet = workbook.addWorksheet("Report");
  worksheet.columns = [
    { width: 24 },
    { width: 34 },
    { width: 24 },
    { width: 34 },
  ];
  worksheet.mergeCells("A1:D1");
  worksheet.getCell("A1").value = options.reportTitle.toUpperCase();
  styleTitle(worksheet.getCell("A1"), 16);
  worksheet.getRow(1).height = 34;

  worksheet.mergeCells("A2:D2");
  worksheet.getCell("A2").value = options.companyName || "Company";
  worksheet.getCell("A2").font = { bold: true, size: 12, color: { argb: "FF1E293B" } };
  worksheet.mergeCells("A3:D3");
  worksheet.getCell("A3").value = options.projectName || "Project";
  worksheet.getCell("A3").font = { color: { argb: "FF475569" }, size: 10 };

  worksheet.getRow(5).values = [
    "Report Reference",
    options.reportNumber || "",
    "Printed On",
    new Date().toLocaleDateString(),
  ];
  [1, 3].forEach((column) => {
    const cell = worksheet.getCell(5, column);
    cell.font = { bold: true, color: { argb: "FF334155" } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFE2E8F0" },
    };
  });
  worksheet.getRow(5).eachCell({ includeEmpty: true }, (cell) => {
    cell.border = thinBorder;
  });

  let currentRow = 7;
  options.sections.forEach((section) => {
    worksheet.mergeCells(currentRow, 1, currentRow, 4);
    worksheet.getCell(currentRow, 1).value = section.title;
    styleSection(worksheet.getCell(currentRow, 1));
    worksheet.getRow(currentRow).height = 22;
    currentRow += 1;

    const fields = section.fields || [];
    for (let index = 0; index < fields.length; index += 2) {
      const firstField = fields[index];
      const secondField = fields[index + 1];
      const row = worksheet.getRow(currentRow);
      row.values = [
        firstField.label,
        toCellValue(
          options.record
            ? getPathValue(options.record, firstField.path)
            : "",
        ),
        secondField?.label || "",
        toCellValue(
          options.record && secondField
            ? getPathValue(options.record, secondField.path)
            : "",
        ),
      ];
      row.height = 30;
      row.eachCell({ includeEmpty: true }, (cell, columnNumber) => {
        cell.border = thinBorder;
        cell.alignment = { vertical: "middle", wrapText: true };
        if (columnNumber === 1 || columnNumber === 3) {
          cell.font = { bold: true, color: { argb: "FF334155" } };
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFF1F5F9" },
          };
        } else if (!options.record) {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFFEFCE8" },
          };
        }
      });
      currentRow += 1;
    }

    if (fields.length === 0) {
      const blankRow = worksheet.getRow(currentRow);
      blankRow.values = ["", "", "", ""];
      blankRow.height = 26;
      blankRow.eachCell({ includeEmpty: true }, (cell) => {
        cell.border = thinBorder;
        if (!options.record) {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFFEFCE8" },
          };
        }
      });
      currentRow += 1;
    }

    (section.tables || []).forEach((table) => {
      addTableWorksheet(
        workbook,
        table,
        options.record,
        options.companyName,
        options.projectName,
      );
    });
    currentRow += 1;
  });

  worksheet.eachRow((row) => {
    row.eachCell({ includeEmpty: true }, (cell) => {
      if (!cell.border) cell.border = thinBorder;
    });
  });
  worksheet.pageSetup = {
    paperSize: 9,
    orientation: "portrait",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: {
      left: 0.35,
      right: 0.35,
      top: 0.5,
      bottom: 0.5,
      header: 0.2,
      footer: 0.2,
    },
  };
  worksheet.headerFooter.oddFooter = "&LJQMS&CPage &P of &N&RConfidential";
  worksheet.views = [{ state: "frozen", ySplit: 5 }];

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${options.fileName.replace(/[\\/:*?"<>|]/g, "-")}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}
