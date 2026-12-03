import type { ReportSignatoryAssignment } from "@/types";
import { dbService } from "@/lib/db";
import { useAuthStore } from "@/stores/useAuthStore";

export const getReportSignatoryDefaults = (
  templateId: string,
): ReportSignatoryAssignment[] => {
  const defaults = useAuthStore
    .getState()
    .company?.settings?.reportSignatoryDefaults?.[templateId];
  if (!Array.isArray(defaults)) return [];

  return defaults
    .filter(
      (assignment) =>
        typeof assignment?.role === "string" &&
        typeof assignment?.name === "string" &&
        assignment.role.trim() !== "" &&
        assignment.name.trim() !== "",
    )
    .map(({ role, name }) => ({ role: role.trim(), name: name.trim() }));
};

export const escapeReportSignatoryHtml = (value: string) =>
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

export const renderReportSignatoryHtml = (
  assignments: ReportSignatoryAssignment[],
) => {
  const configured = assignments.filter(
    (assignment) =>
      typeof assignment?.role === "string" &&
      typeof assignment?.name === "string" &&
      assignment.role.trim() !== "" &&
      assignment.name.trim() !== "",
  );
  if (configured.length === 0) return "";

  const rows = configured
    .map(
      ({ role, name }) => `
        <tr>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;font-weight:700;width:28%;">${escapeReportSignatoryHtml(role)}</td>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;width:32%;">${escapeReportSignatoryHtml(name)}</td>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;color:#64748b;">Signature: ____________________ &nbsp; Date: __________</td>
        </tr>
      `,
    )
    .join("");

  return `
    <div style="margin-top:12px;page-break-inside:avoid;font-family:'Segoe UI',Arial,sans-serif;font-size:8px;color:#334155;">
      <div style="background:#0f172a;color:#fff;border-left:3px solid #ea580c;padding:6px 8px;font-weight:800;text-transform:uppercase;">
        Designated Signatories — Signature Required
      </div>
      <table style="width:100%;border-collapse:collapse;margin-top:3px;">
        <tbody>${rows}</tbody>
      </table>
    </div>
  `;
};

const PRINT_SIGNATORY_ROLES: Record<string, string[]> = {
  weekly: ["Prepared By", "Reviewed By", "Approved By"],
  "site-observation": [
    "INSPECTED BY (QA/QC LEAD)",
    "ACKNOWLEDGED BY (SITE ENGINEER / CONSTRUCTION MANAGER)",
  ],
  ncr: ["QA/QC Engineer / Inspector", "Site / Construction Manager", "Resident Engineer / Consultant"],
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

const renderPrintSignatoryRow = (
  assignment: ReportSignatoryAssignment,
  index: number,
) => `
  <div class="report-signatory-input-row">
    <label>
      <span>Role</span>
      <input data-signatory-role value="${escapeReportSignatoryHtml(assignment.role)}" aria-label="Signatory ${index + 1} role">
    </label>
    <label>
      <span>Name</span>
      <input data-signatory-name list="report-signatory-personnel" value="${escapeReportSignatoryHtml(assignment.name)}" aria-label="Signatory ${index + 1} name" placeholder="Enter a name">
    </label>
    <button type="button" class="report-signatory-remove" aria-label="Remove signatory">Remove</button>
  </div>
`;

const getPrintSignatoryDefaults = (
  templateId: string,
): ReportSignatoryAssignment[] => {
  const defaults =
    useAuthStore.getState().company?.settings?.reportSignatoryDefaults?.[
      templateId
    ];
  if (!Array.isArray(defaults)) return [];

  return defaults
    .filter(
      (assignment) =>
        typeof assignment?.role === "string" &&
        typeof assignment?.name === "string" &&
        assignment.role.trim() !== "",
    )
    .map(({ role, name }) => ({ role: role.trim(), name: name.trim() }));
};

export const renderReportSignatoryPrintControls = (templateId: string) => {
  const defaults = getPrintSignatoryDefaults(templateId);
  const rows =
    defaults.length > 0
      ? defaults
      : (PRINT_SIGNATORY_ROLES[templateId] || [
          "Prepared By",
          "Reviewed By",
          "Approved By",
        ]).map((role) => ({ role, name: "" }));

  return `
    <section class="report-signatory-print-controls no-print" id="report-signatory-print-controls" data-template-id="${escapeReportSignatoryHtml(templateId)}">
      <h2>Choose report signatories</h2>
      <p>Review or change the names for this printout. Choose a personnel suggestion or type another name; changes apply to this printout only.</p>
      <div id="report-signatory-input-rows">${rows.map(renderPrintSignatoryRow).join("")}</div>
      <datalist id="report-signatory-personnel"></datalist>
      <p id="report-signatory-personnel-status" role="status">Loading personnel suggestions...</p>
      <div class="report-signatory-print-actions">
        <button type="button" id="report-signatory-add">Add signatory</button>
        <button type="button" id="report-signatory-print">Continue to Print</button>
      </div>
    </section>
  `;
};

export const REPORT_SIGNATORY_PRINT_STYLES = `
  .report-signatory-print-controls {
    max-width: 190mm;
    margin: 12px auto;
    padding: 14px;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    background: #f8fafc;
    color: #0f172a;
    font: 13px 'Segoe UI', Arial, sans-serif;
  }
  .report-signatory-print-controls h2 { margin: 0 0 4px; font-size: 16px; }
  .report-signatory-print-controls p { margin: 0 0 10px; color: #475569; }
  .report-signatory-input-row {
    display: grid;
    grid-template-columns: minmax(110px, 0.8fr) minmax(160px, 1.2fr) auto;
    gap: 8px;
    align-items: end;
    margin: 7px 0;
  }
  .report-signatory-input-row label { display: grid; gap: 3px; font-size: 11px; font-weight: 700; }
  .report-signatory-input-row input {
    width: 100%;
    min-height: 34px;
    padding: 6px 8px;
    border: 1px solid #94a3b8;
    border-radius: 4px;
    background: white;
    color: #0f172a;
    font: inherit;
  }
  .report-signatory-print-actions { display: flex; gap: 8px; margin-top: 12px; }
  .report-signatory-print-actions button, .report-signatory-remove {
    min-height: 34px;
    padding: 6px 10px;
    border: 1px solid #94a3b8;
    border-radius: 4px;
    background: white;
    color: #0f172a;
    font: 700 12px 'Segoe UI', Arial, sans-serif;
    cursor: pointer;
  }
  #report-signatory-print { border-color: #0f172a; background: #0f172a; color: white; }
  @media print { .report-signatory-print-controls { display: none !important; } }
`;

export const REPORT_SIGNATORY_PRINT_SCRIPT = `
  (() => {
    const controls = document.getElementById("report-signatory-print-controls");
    if (!controls) return;

    const rows = document.getElementById("report-signatory-input-rows");
    const templateId = controls.dataset.templateId;

    const addRow = (role = "", name = "") => {
      const row = document.createElement("div");
      row.className = "report-signatory-input-row";
      const roleLabel = document.createElement("label");
      const roleCaption = document.createElement("span");
      roleCaption.textContent = "Role";
      const roleInput = document.createElement("input");
      roleInput.dataset.signatoryRole = "";
      roleInput.value = role;
      roleLabel.append(roleCaption, roleInput);
      const nameLabel = document.createElement("label");
      const nameCaption = document.createElement("span");
      nameCaption.textContent = "Name";
      const nameInput = document.createElement("input");
      nameInput.dataset.signatoryName = "";
      nameInput.setAttribute("list", "report-signatory-personnel");
      nameInput.placeholder = "Enter a name";
      nameInput.value = name;
      nameLabel.append(nameCaption, nameInput);
      const removeButton = document.createElement("button");
      removeButton.type = "button";
      removeButton.className = "report-signatory-remove";
      removeButton.textContent = "Remove";
      removeButton.setAttribute("aria-label", "Remove signatory");
      row.append(roleLabel, nameLabel, removeButton);
      rows.append(row);
    };

    const appendSignatoryOutput = (assignments) => {
      document.getElementById("report-signatory-output")?.remove();
      if (!assignments.length) return;

      const section = document.createElement("section");
      section.id = "report-signatory-output";
      section.style.cssText = "margin-top:12px;page-break-inside:avoid;font-family:'Segoe UI',Arial,sans-serif;font-size:8px;color:#334155;";
      const heading = document.createElement("div");
      heading.textContent = "Designated Signatories — Signature Required";
      heading.style.cssText = "background:#0f172a;color:#fff;border-left:3px solid #ea5800;padding:6px 8px;font-weight:800;text-transform:uppercase;";
      const table = document.createElement("table");
      table.style.cssText = "width:100%;border-collapse:collapse;margin-top:3px;";
      const body = document.createElement("tbody");
      assignments.forEach((assignment) => {
        const row = document.createElement("tr");
        [assignment.role, assignment.name, "Signature: ____________________   Date: __________"].forEach((value, index) => {
          const cell = document.createElement("td");
          cell.textContent = value;
          cell.style.cssText = "border:1px solid #cbd5e1;padding:6px 8px;" + (index === 0 ? "font-weight:700;width:28%;" : index === 1 ? "width:32%;" : "color:#64748b;");
          row.append(cell);
        });
        body.append(row);
      });
      table.append(body);
      section.append(heading, table);
      document.querySelector(".page-container")?.append(section);
    };

    controls.addEventListener("click", (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      if (target.id === "report-signatory-add") {
        addRow();
      } else if (target.classList.contains("report-signatory-remove")) {
        target.closest(".report-signatory-input-row")?.remove();
      } else if (target.id === "report-signatory-print") {
        const enteredAssignments = Array.from(rows.querySelectorAll(".report-signatory-input-row"))
          .map((row) => ({
            role: row.querySelector("[data-signatory-role]").value.trim(),
            name: row.querySelector("[data-signatory-name]").value.trim(),
          }));
        const assignments = enteredAssignments.filter(
          (assignment) => assignment.role && assignment.name,
        );

        if (templateId === "site-observation" || templateId === "ncr") {
          enteredAssignments.forEach((assignment, index) => {
            const role = document.querySelector('[data-report-signatory-role="' + index + '"]');
            const name = document.querySelector('[data-report-signatory-name="' + index + '"]');
            if (role && assignment.role) role.textContent = assignment.role;
            if (name && assignment.name) name.textContent = assignment.name;
          });
          appendSignatoryOutput(
            assignments.slice(templateId === "site-observation" ? 2 : 3),
          );
        } else {
          document.getElementById("report-signatory-output")?.remove();
          if (assignments.length) {
            const section = document.createElement("section");
            section.id = "report-signatory-output";
            section.style.cssText = "margin-top:12px;page-break-inside:avoid;font-family:'Segoe UI',Arial,sans-serif;font-size:8px;color:#334155;";
            const heading = document.createElement("div");
            heading.textContent = "Designated Signatories — Signature Required";
            heading.style.cssText = "background:#0f172a;color:#fff;border-left:3px solid #ea580c;padding:6px 8px;font-weight:800;text-transform:uppercase;";
            const table = document.createElement("table");
            table.style.cssText = "width:100%;border-collapse:collapse;margin-top:3px;";
            const body = document.createElement("tbody");
            assignments.forEach((assignment) => {
              const row = document.createElement("tr");
              [assignment.role, assignment.name, "Signature: ____________________   Date: __________"].forEach((value, index) => {
                const cell = document.createElement("td");
                cell.textContent = value;
                cell.style.cssText = "border:1px solid #cbd5e1;padding:6px 8px;" + (index === 0 ? "font-weight:700;width:28%;" : index === 1 ? "width:32%;" : "color:#64748b;");
                row.append(cell);
              });
              body.append(row);
            });
            table.append(body);
            section.append(heading, table);
            document.querySelector(".page-container")?.append(section);
          }
        }

        const images = Array.from(document.images);
        Promise.all(images.map((image) => image.complete
          ? Promise.resolve()
          : new Promise((resolve) => {
              image.addEventListener("load", resolve, { once: true });
              image.addEventListener("error", resolve, { once: true });
            })))
          .then(() => window.print());
      }
    });
  })();
`;

export const loadReportSignatoryPersonnelSuggestions = async (
  printWindow: Window,
) => {
  const companyId =
    useAuthStore.getState().currentUser?.companyId ||
    useAuthStore.getState().company?.id;
  const status = printWindow.document.getElementById(
    "report-signatory-personnel-status",
  );
  if (!companyId) {
    if (status) status.textContent = "Type a name manually.";
    return;
  }

  try {
    const users = await dbService.getUsers(companyId);
    if (printWindow.closed) return;
    const datalist = printWindow.document.getElementById(
      "report-signatory-personnel",
    );
    const names = Array.from(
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
    ).sort((first, second) => first.localeCompare(second));

    names.forEach((name) => {
      const option = printWindow.document.createElement("option");
      option.value = name;
      datalist?.append(option);
    });
    if (status) {
      status.textContent = names.length
        ? "Personnel suggestions are ready; you can also type another name."
        : "No personnel suggestions found. You can type a name manually.";
    }
  } catch (error) {
    console.error("Failed to load personnel suggestions for report printing:", error);
    if (!printWindow.closed && status) {
      status.textContent =
        "Personnel suggestions could not be loaded. You can type a name manually.";
    }
  }
};
