import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

function formatPlainINR(value) {
  const num = Math.round(Number(value || 0) * 100) / 100;
  return `Rs. ${num.toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

function formatDateDisplay(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function detectImageFormat(dataUrl = "") {
  if (typeof dataUrl !== "string") return "PNG";
  if (dataUrl.startsWith("data:image/jpeg") || dataUrl.startsWith("data:image/jpg")) return "JPEG";
  if (dataUrl.startsWith("data:image/webp")) return "WEBP";
  return "PNG";
}

/**
 * Generates and downloads a branded Tax Invoice / Fee Receipt PDF for a payment record.
 */
export function downloadBrandedInvoicePdf(payment, settings = {}) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;

  const isGst = Boolean(settings.gstEnabled);
  const schoolName = settings.schoolDisplayName || "Driving School";
  const tagline = settings.tagline || "";
  const invoiceNo = payment?.invoiceNumber || `INV-${new Date().getFullYear()}-0001`;
  const gst = payment?.gstBreakup || {
    taxableAmount: Number(payment?.amount || 0),
    cgstRate: 0,
    sgstRate: 0,
    cgstAmount: 0,
    sgstAmount: 0,
    totalTax: 0,
    grossAmount: Number(payment?.amount || 0),
  };

  // Top dark accent band
  doc.setFillColor(30, 34, 45);
  doc.rect(0, 0, pageWidth, 34, "F");

  let headerTextX = margin;
  if (settings.logoDataUrl) {
    try {
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(margin, 5, 22, 22, 2, 2, "F");
      doc.addImage(
        settings.logoDataUrl,
        detectImageFormat(settings.logoDataUrl),
        margin + 1,
        6,
        20,
        20
      );
      headerTextX = margin + 26;
    } catch {
      // Skip invalid image safely
    }
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text(schoolName, headerTextX, 13);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(210, 215, 225);
  if (tagline) doc.text(tagline, headerTextX, 18.5);
  const contactLine = [settings.phone, settings.email].filter(Boolean).join("  |  ");
  if (contactLine) doc.text(contactLine, headerTextX, 23.5);
  if (settings.address) {
    doc.text(String(settings.address).slice(0, 75), headerTextX, 28.5);
  }

  // Right title badge
  doc.setTextColor(255, 195, 140);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(isGst ? "TAX INVOICE" : "FEE RECEIPT", pageWidth - margin, 13, { align: "right" });
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(9.5);
  doc.text(`# ${invoiceNo}`, pageWidth - margin, 19.5, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text(`Date: ${formatDateDisplay(payment?.collectedAt)}`, pageWidth - margin, 25, {
    align: "right",
  });

  // Registration & Tax metadata strip
  let y = 42;
  const regBits = [];
  if (settings.gstin) regBits.push(`GSTIN: ${settings.gstin}`);
  if (settings.panOrRegNo) regBits.push(`Reg / PAN: ${settings.panOrRegNo}`);
  if (isGst && settings.sacCode) regBits.push(`SAC: ${settings.sacCode}`);
  if (regBits.length > 0) {
    doc.setFillColor(246, 247, 249);
    doc.roundedRect(margin, y - 4, pageWidth - margin * 2, 8, 1.5, 1.5, "F");
    doc.setTextColor(60, 65, 75);
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "bold");
    doc.text(regBits.join("     |     "), margin + 3, y + 1.2);
    y += 11;
  }

  // Billed To + Payment Details two-column box
  doc.setDrawColor(225, 228, 234);
  doc.roundedRect(margin, y, (pageWidth - margin * 2 - 6) / 2, 26, 2, 2, "S");
  doc.roundedRect(
    margin + (pageWidth - margin * 2 - 6) / 2 + 6,
    y,
    (pageWidth - margin * 2 - 6) / 2,
    26,
    2,
    2,
    "S"
  );

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(120, 125, 135);
  doc.text("BILLED TO (STUDENT)", margin + 4, y + 6);
  doc.text("PAYMENT DETAILS", margin + (pageWidth - margin * 2 - 6) / 2 + 10, y + 6);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(25, 28, 36);
  doc.text(String(payment?.studentName || "Student"), margin + 4, y + 13);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(80, 85, 95);
  if (payment?.studentMobile) {
    doc.text(`Mobile: ${payment.studentMobile}`, margin + 4, y + 18.5);
  }
  doc.text(`Course: ${payment?.packageName || "Driving Training"}`, margin + 4, y + 23.5);

  const rightBoxX = margin + (pageWidth - margin * 2 - 6) / 2 + 10;
  doc.setFontSize(9);
  doc.text(`Method: ${payment?.paymentMethod || "Cash"}`, rightBoxX, y + 13);
  doc.text(
    `Paid Till Date: ${formatPlainINR(payment?.studentPaidTotal ?? gst.grossAmount)}`,
    rightBoxX,
    18.5 + y
  );
  doc.text(
    `Balance Due: ${formatPlainINR(payment?.studentRemainingDue ?? 0)}`,
    rightBoxX,
    23.5 + y
  );

  y += 34;

  // Line item table
  const itemRows = [
    [
      "1",
      `${payment?.packageName || "Driving Training Course"}\n${payment?.note || "Tuition / Training Fee"}`,
      isGst ? settings.sacCode || "999293" : "-",
      formatPlainINR(gst.taxableAmount),
    ],
  ];

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [["#", "Description", isGst ? "SAC" : "Ref", "Amount"]],
    body: itemRows,
    headStyles: { fillColor: [193, 85, 44], textColor: 255, fontSize: 9 },
    styles: { fontSize: 9, cellPadding: 4 },
    columnStyles: {
      0: { cellWidth: 12 },
      2: { cellWidth: 26, halign: "center" },
      3: { cellWidth: 38, halign: "right" },
    },
  });

  let afterTableY = doc.lastAutoTable.finalY + 8;

  // Totals block aligned right
  const summaryX = pageWidth - margin - 76;
  const valX = pageWidth - margin;
  doc.setFontSize(9.5);
  doc.setTextColor(65, 70, 80);

  if (isGst) {
    doc.text("Taxable Value:", summaryX, afterTableY);
    doc.text(formatPlainINR(gst.taxableAmount), valX, afterTableY, { align: "right" });
    afterTableY += 6;

    doc.text(`CGST (${gst.cgstRate}%):`, summaryX, afterTableY);
    doc.text(formatPlainINR(gst.cgstAmount), valX, afterTableY, { align: "right" });
    afterTableY += 6;

    doc.text(`SGST (${gst.sgstRate}%):`, summaryX, afterTableY);
    doc.text(formatPlainINR(gst.sgstAmount), valX, afterTableY, { align: "right" });
    afterTableY += 7;
  }

  doc.setFillColor(246, 247, 249);
  doc.roundedRect(summaryX - 4, afterTableY - 5, 80, 11, 1.5, 1.5, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(25, 28, 36);
  doc.text(isGst ? "Grand Total:" : "Amount Received:", summaryX, afterTableY + 2);
  doc.setTextColor(193, 85, 44);
  doc.text(formatPlainINR(gst.grossAmount), valX, afterTableY + 2, { align: "right" });

  // Signature & Terms Footer
  const footerY = Math.max(afterTableY + 28, 225);
  doc.setDrawColor(225, 228, 234);
  doc.line(margin, footerY - 6, pageWidth - margin, footerY - 6);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(70, 75, 85);
  doc.text("Terms & Notes:", margin, footerY);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  const termsLines = doc.splitTextToSize(
    settings.termsNote || "Fees once paid are non-refundable.",
    110
  );
  doc.text(termsLines, margin, footerY + 5);

  if (settings.signatureDataUrl) {
    try {
      doc.addImage(
        settings.signatureDataUrl,
        detectImageFormat(settings.signatureDataUrl),
        pageWidth - margin - 42,
        footerY - 2,
        38,
        16
      );
    } catch {
      // Skip invalid image safely
    }
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(40, 45, 55);
  doc.text("Authorized Signatory", pageWidth - margin - 23, footerY + 19, { align: "center" });

  const safeStudent = String(payment?.studentName || "student")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-");
  doc.save(`${invoiceNo}-${safeStudent}.pdf`);
}

/**
 * Downloads a multi-section Accountant (CA) CSV ledger bundle for the selected period.
 */
export function downloadCaCsvBundle(bundle) {
  if (!bundle) return;
  const s = bundle.summary || {};
  const periodLabel =
    bundle.period?.startDate && bundle.period?.endDate
      ? `${bundle.period.startDate} to ${bundle.period.endDate}`
      : "All Time";

  const rows = [
    ["ACCOUNTANT (CA) FINANCIAL BUNDLE", bundle.invoiceSettings?.schoolDisplayName || "Driving School"],
    ["Period", periodLabel],
    ["GSTIN", bundle.invoiceSettings?.gstin || "N/A"],
    ["PAN / Reg No.", bundle.invoiceSettings?.panOrRegNo || "N/A"],
    [],
    ["SUMMARY METRIC", "VALUE (INR)"],
    ["Total Invoices Issued", s.invoiceCount || 0],
    ["Taxable Fee Revenue", s.taxableRevenue || 0],
    ["CGST Collected", s.cgstCollected || 0],
    ["SGST Collected", s.sgstCollected || 0],
    ["Gross Fee Revenue (incl. Tax)", s.grossRevenue || 0],
    ["Operational Expenses (Paid)", s.operationalExpenses || 0],
    ["Instructor Payroll & Advances (Paid)", s.payrollExpenses || 0],
    ["Total Paid Expenses", s.totalExpenses || 0],
    ["Net Profit / Surplus", s.netProfit || 0],
    ["Outstanding Student Receivables", s.outstandingDues || 0],
    [],
    [
      "SALES / FEE INVOICES REGISTER",
      "Invoice No",
      "Date",
      "Student Name",
      "Mobile",
      "Course / Package",
      "Method",
      "Taxable Value",
      "CGST",
      "SGST",
      "Gross Amount",
    ],
    ...(bundle.invoices || []).map((inv) => [
      "INV",
      inv.invoiceNumber || inv.id,
      formatDateDisplay(inv.collectedAt),
      inv.studentName,
      inv.studentMobile || "",
      inv.packageName || "Course",
      inv.paymentMethod || "Cash",
      inv.gstBreakup?.taxableAmount ?? inv.amount,
      inv.gstBreakup?.cgstAmount ?? 0,
      inv.gstBreakup?.sgstAmount ?? 0,
      inv.gstBreakup?.grossAmount ?? inv.amount,
    ]),
    [],
    ["EXPENSES & PAYROLL REGISTER", "Date", "Category", "Source", "Description", "Status", "Amount (INR)"],
    ...(bundle.expenses || []).map((exp) => [
      "EXP",
      exp.date,
      exp.category,
      exp.source,
      exp.description,
      exp.status,
      exp.amount,
    ]),
    [],
    ["OUTSTANDING RECEIVABLES", "Student", "Mobile", "Package", "Total Fee", "Paid", "Balance Due"],
    ...(bundle.outstandingStudents || []).map((st) => [
      "DUE",
      st.name,
      st.mobile || "",
      st.packageName,
      st.totalAmount,
      st.amountPaid,
      st.remainingAmount,
    ]),
  ];

  const csv = rows
    .map((r) => r.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(","))
    .join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `CA-Bundle-${bundle.period?.startDate || "all"}-to-${
    bundle.period?.endDate || new Date().toISOString().slice(0, 10)
  }.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * Downloads a multi-section Accountant (CA) PDF Audit Bundle.
 */
export function downloadCaPdfBundle(bundle) {
  if (!bundle) return;
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const settings = bundle.invoiceSettings || {};
  const s = bundle.summary || {};
  const periodLabel =
    bundle.period?.startDate && bundle.period?.endDate
      ? `${bundle.period.startDate} to ${bundle.period.endDate}`
      : "All Recorded History";

  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text(`${settings.schoolDisplayName || "Driving School"} — CA Financial Bundle`, 14, 16);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(95, 100, 110);
  doc.text(
    `Period: ${periodLabel}${settings.gstin ? `  |  GSTIN: ${settings.gstin}` : ""}${
      settings.panOrRegNo ? `  |  PAN/Reg: ${settings.panOrRegNo}` : ""
    }`,
    14,
    22
  );

  autoTable(doc, {
    startY: 28,
    head: [["Accountant Summary Metric", "Value"]],
    body: [
      ["Invoices Issued", String(s.invoiceCount || 0)],
      ["Taxable Revenue", formatPlainINR(s.taxableRevenue)],
      ["CGST + SGST Collected", `${formatPlainINR(s.cgstCollected)} + ${formatPlainINR(s.sgstCollected)}`],
      ["Gross Revenue (Collected)", formatPlainINR(s.grossRevenue)],
      ["Operational Expenses (Paid)", formatPlainINR(s.operationalExpenses)],
      ["Instructor Payroll & Advances (Paid)", formatPlainINR(s.payrollExpenses)],
      ["Net Surplus / Profit", formatPlainINR(s.netProfit)],
      ["Outstanding Student Receivables", `${formatPlainINR(s.outstandingDues)} (${s.outstandingCount || 0} students)`],
    ],
    headStyles: { fillColor: [30, 34, 45] },
    styles: { fontSize: 9 },
  });

  if ((bundle.invoices || []).length > 0) {
    autoTable(doc, {
      startY: doc.lastAutoTable.finalY + 8,
      head: [["Invoice #", "Date", "Student", "Method", "Taxable", "GST", "Total"]],
      body: bundle.invoices.slice(0, 60).map((inv) => [
        inv.invoiceNumber || "-",
        formatDateDisplay(inv.collectedAt),
        inv.studentName,
        inv.paymentMethod || "Cash",
        formatPlainINR(inv.gstBreakup?.taxableAmount ?? inv.amount),
        formatPlainINR(inv.gstBreakup?.totalTax ?? 0),
        formatPlainINR(inv.gstBreakup?.grossAmount ?? inv.amount),
      ]),
      headStyles: { fillColor: [193, 85, 44] },
      styles: { fontSize: 8 },
    });
  }

  if ((bundle.expenses || []).length > 0) {
    autoTable(doc, {
      startY: doc.lastAutoTable.finalY + 8,
      head: [["Date", "Category", "Description", "Status", "Amount"]],
      body: bundle.expenses.slice(0, 60).map((exp) => [
        exp.date,
        exp.category,
        exp.description,
        exp.status,
        formatPlainINR(exp.amount),
      ]),
      headStyles: { fillColor: [55, 65, 81] },
      styles: { fontSize: 8 },
    });
  }

  doc.save(
    `CA-Audit-Report-${bundle.period?.startDate || "all"}-to-${
      bundle.period?.endDate || new Date().toISOString().slice(0, 10)
    }.pdf`
  );
}
