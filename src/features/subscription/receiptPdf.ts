import type { jsPDF } from "jspdf";
import type { ReceiptDto } from "../../api/subscriptionTypes";
import { istDate, istDateTime } from "../../api/subscriptionTypes";

/** "Rs. 4,592.80" - always two decimals; the built-in PDF fonts have no ₹ glyph. */
export function pdfInr(paise: number): string {
  const sign = paise < 0 ? "- " : "";
  const abs = Math.abs(Math.round(paise));
  return `${sign}Rs. ${Math.floor(abs / 100).toLocaleString("en-IN")}.${String(abs % 100).padStart(2, "0")}`;
}

const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
const belowHundred = (n: number) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? `-${ONES[n % 10]}` : ""}`);
const belowThousand = (n: number) => [n >= 100 ? `${ONES[Math.floor(n / 100)]} Hundred` : "", belowHundred(n % 100)].filter(Boolean).join(" ");

/** Indian-system words: 58882 paise -> "Rupees Five Hundred Eighty-Eight and Eighty-Two Paise Only". */
export function amountInWords(paise: number): string {
  let rupees = Math.floor(Math.abs(paise) / 100);
  const rest = Math.abs(paise) % 100;
  const parts: string[] = [];
  for (const [size, name] of [[10_000_000, "Crore"], [100_000, "Lakh"], [1_000, "Thousand"]] as const) {
    if (rupees >= size) {
      parts.push(`${belowThousand(Math.floor(rupees / size))} ${name}`);
      rupees %= size;
    }
  }
  if (rupees) parts.push(belowThousand(rupees));
  const words = parts.join(" ") || "Zero";
  return `Rupees ${words}${rest ? ` and ${belowHundred(rest)} Paise` : ""} Only`;
}

/** The price lines a receipt shows, in order - also used on screen. */
export function receiptLines(receipt: Pick<ReceiptDto, "quote">): Array<[string, number]> {
  const q = receipt.quote;
  const lines: Array<[string, number]> = [["Plan price", q.basePaise]];
  if (q.planDiscountPaise) lines.push(["Plan discount", -q.planDiscountPaise]);
  if (q.offer?.discountPaise) lines.push([`Offer: ${q.offer.name}`, -q.offer.discountPaise]);
  if (q.coupon?.discountPaise) lines.push([`Coupon ${q.coupon.code}`, -q.coupon.discountPaise]);
  if (q.taxPaise || q.taxBps) lines.push([`${q.taxLabel} @ ${(q.taxBps / 100).toFixed(q.taxBps % 100 ? 2 : 0)}%`, q.taxPaise]);
  return lines;
}

type Rgb = [number, number, number];
const INK: Rgb = [19, 34, 56];
const MUTED: Rgb = [97, 114, 138];
const FAINT: Rgb = [139, 155, 176];
const LINE: Rgb = [220, 229, 240];
const SOFT: Rgb = [245, 248, 252];
const BRAND: Rgb = [37, 99, 235];
const NAVY: Rgb = [11, 31, 77];
const GREEN: Rgb = [7, 134, 95];
const GREEN_SOFT: Rgb = [227, 249, 242];

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const M = 48; // page margin
const CONTENT_W = PAGE_W - M * 2;

/** Lays out the receipt as an A4 tax-invoice-style PDF. Kept separate from saving so it can be rendered in tests. */
export async function buildReceiptPdf(receipt: ReceiptDto): Promise<jsPDF> {
  const [{ jsPDF: JsPdf }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new JsPdf({ unit: "pt", format: "a4" });
  doc.setProperties({ title: `Receipt ${receipt.receiptNumber}`, subject: `${receipt.planName} subscription`, author: receipt.business.name });

  const text = (value: string, x: number, y: number, { size = 9, bold = false, color = INK, align = "left" as "left" | "right" | "center", maxWidth }: { size?: number; bold?: boolean; color?: Rgb; align?: "left" | "right" | "center"; maxWidth?: number } = {}) => {
    doc.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size).setTextColor(...color);
    doc.text(value, x, y, { align, maxWidth });
  };
  const label = (value: string, x: number, y: number, align: "left" | "right" = "left") => {
    doc.setCharSpace(0.8);
    text(value.toUpperCase(), x, y, { size: 7, bold: true, color: FAINT, align });
    doc.setCharSpace(0);
  };
  const rule = (y: number, x1 = M, x2 = PAGE_W - M, color: Rgb = LINE, width = 0.75) => {
    doc.setDrawColor(...color).setLineWidth(width).line(x1, y, x2, y);
  };

  // --- header band ---------------------------------------------------------------------------------------------
  doc.setFillColor(...NAVY).rect(0, 0, PAGE_W, 128, "F");
  doc.setFillColor(...BRAND).rect(0, 128, PAGE_W, 3, "F");
  doc.setFillColor(...BRAND).roundedRect(M, 40, 36, 36, 8, 8, "F");
  text(receipt.business.name.slice(0, 1).toUpperCase(), M + 18, 64, { size: 18, bold: true, color: [255, 255, 255], align: "center" });
  text(receipt.business.name, M + 50, 56, { size: 17, bold: true, color: [255, 255, 255] });
  text(receipt.business.gstin ? `GSTIN ${receipt.business.gstin}` : "Options intelligence platform", M + 50, 72, { size: 8.5, color: [176, 196, 230] });

  text("PAYMENT RECEIPT", PAGE_W - M, 52, { size: 8.5, bold: true, color: [147, 180, 255], align: "right" });
  text(receipt.receiptNumber, PAGE_W - M, 72, { size: 13, bold: true, color: [255, 255, 255], align: "right" });
  text(`Issued ${istDate(receipt.paidAt)}`, PAGE_W - M, 88, { size: 8.5, color: [176, 196, 230], align: "right" });

  // --- amount summary ------------------------------------------------------------------------------------------
  let y = 162;
  doc.setFillColor(...SOFT).setDrawColor(...LINE).setLineWidth(0.75).roundedRect(M, y, CONTENT_W, 70, 8, 8, "FD");
  label("Amount paid", M + 20, y + 24);
  text(pdfInr(receipt.quote.totalPaise), M + 20, y + 50, { size: 22, bold: true });
  // PAID pill
  const pillW = 52;
  doc.setFillColor(...GREEN_SOFT).roundedRect(PAGE_W - M - 20 - pillW, y + 16, pillW, 18, 9, 9, "F");
  doc.setCharSpace(1);
  text("PAID", PAGE_W - M - 20 - pillW / 2, y + 28.5, { size: 8, bold: true, color: GREEN, align: "center" });
  doc.setCharSpace(0);
  text(`on ${istDateTime(receipt.paidAt)}`, PAGE_W - M - 20, y + 50, { size: 9, color: MUTED, align: "right" });

  // --- parties & details (three columns) -----------------------------------------------------------------------
  y += 102;
  const colW = CONTENT_W / 3;
  const column = (x: number, title: string, rows: Array<[string, string]>) => {
    label(title, x, y);
    let rowY = y + 18;
    for (const [primary, secondary] of rows) {
      text(primary, x, rowY, { size: 9.5, bold: true, maxWidth: colW - 16 });
      if (secondary) text(secondary, x, rowY + 13, { size: 8.5, color: MUTED, maxWidth: colW - 16 });
      rowY += secondary ? 32 : 18;
    }
  };
  column(M, "Billed to", [[receipt.customer.name ?? receipt.customer.email, receipt.customer.name ? receipt.customer.email : ""]]);
  column(M + colW, "Subscription", [
    [receipt.planName, "TradeBuddy Premium"],
    [receipt.periodStart ? `${istDate(receipt.periodStart)} - ${istDate(receipt.periodEnd)}` : "-", "Access period"],
  ]);
  const paymentRef = receipt.providerPaymentId ?? (receipt.provider === "NONE" ? "No payment due" : "-");
  column(M + colW * 2, "Payment", [
    [receipt.provider === "NONE" ? "Fully discounted" : `Paid via ${receipt.provider.charAt(0)}${receipt.provider.slice(1).toLowerCase()}`, "Payment method"],
    [paymentRef, "Payment reference"],
  ]);

  // --- line items ----------------------------------------------------------------------------------------------
  y += 92;
  const q = receipt.quote;
  const period = receipt.periodStart ? `Premium access, ${istDate(receipt.periodStart)} to ${istDate(receipt.periodEnd)}` : "Premium access";
  autoTable(doc, {
    startY: y,
    margin: { left: M, right: M },
    head: [["Description", "Qty", "Amount"]],
    body: [[`${receipt.planName} plan`, "1", pdfInr(q.basePaise)]],
    theme: "plain",
    styles: { font: "helvetica", fontSize: 9.5, textColor: INK, cellPadding: { top: 10, bottom: 10, left: 12, right: 12 }, lineColor: LINE, valign: "middle" },
    headStyles: { fillColor: SOFT, textColor: MUTED, fontStyle: "bold", fontSize: 7.5, cellPadding: { top: 8, bottom: 8, left: 12, right: 12 } },
    bodyStyles: { minCellHeight: 46 },
    columnStyles: { 0: { cellWidth: "auto", fontStyle: "bold", valign: "top" }, 1: { cellWidth: 50, halign: "center" }, 2: { cellWidth: 110, halign: "right" } },
    didParseCell: (data) => {
      if (data.section === "head" && data.column.index > 0) data.cell.styles.halign = data.column.index === 1 ? "center" : "right";
      if (data.section === "body") data.cell.styles.lineWidth = { bottom: 0.75 };
    },
    didDrawCell: (data) => {
      // The access period as a muted second line under the plan name.
      if (data.section === "body" && data.column.index === 0) text(period, data.cell.x + 12, data.cell.y + 34, { size: 8.5, color: MUTED });
    },
  });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 20;

  // --- totals --------------------------------------------------------------------------------------------------
  const totalsX = PAGE_W - M - 230;
  const totalRow = (name: string, paise: number, tone: Rgb = INK, bold = false) => {
    text(name, totalsX, y, { size: 9.5, color: bold ? INK : MUTED, bold });
    text(pdfInr(paise), PAGE_W - M - 12, y, { size: 9.5, color: tone, bold, align: "right" });
    y += 20;
  };
  totalRow("Plan price", q.basePaise);
  if (q.planDiscountPaise) totalRow("Plan discount", -q.planDiscountPaise, GREEN);
  if (q.offer?.discountPaise) totalRow(`Offer: ${q.offer.name}`, -q.offer.discountPaise, GREEN);
  if (q.coupon?.discountPaise) totalRow(`Coupon ${q.coupon.code}`, -q.coupon.discountPaise, GREEN);
  rule(y - 8, totalsX, PAGE_W - M);
  y += 6;
  totalRow("Taxable value", q.taxablePaise, INK, true);
  if (q.taxPaise || q.taxBps) totalRow(`${q.taxLabel} @ ${(q.taxBps / 100).toFixed(q.taxBps % 100 ? 2 : 0)}%`, q.taxPaise);
  doc.setFillColor(...NAVY).roundedRect(totalsX - 12, y - 6, PAGE_W - M - totalsX + 12, 34, 6, 6, "F");
  text("Total paid", totalsX, y + 15, { size: 10.5, bold: true, color: [255, 255, 255] });
  text(pdfInr(q.totalPaise), PAGE_W - M - 12, y + 15, { size: 12, bold: true, color: [255, 255, 255], align: "right" });
  y += 46;
  if (q.discountPaise > 0) {
    text(`You saved ${pdfInr(q.discountPaise)} on this order`, PAGE_W - M - 12, y, { size: 8.5, bold: true, color: GREEN, align: "right" });
    y += 16;
  }

  // Amount in words, left of the totals block's bottom.
  label("Amount in words", M, y + 10);
  text(amountInWords(q.totalPaise), M, y + 26, { size: 9, maxWidth: CONTENT_W });
  y += 52;

  // --- notes ---------------------------------------------------------------------------------------------------
  rule(y);
  y += 22;
  label("Notes", M, y);
  const notes = [
    "Thank you for subscribing to TradeBuddy Premium.",
    "This is a one-time payment for the period above. Nothing renews or is debited automatically.",
    ...(receipt.providerOrderId ? [`Order reference ${receipt.providerOrderId}${receipt.providerPaymentId ? ` · Payment ${receipt.providerPaymentId}` : ""}.`] : []),
    "A subscription gives access to software features only - it is not investment advice.",
  ];
  notes.forEach((note, i) => text(note, M, y + 18 + i * 14, { size: 8.5, color: MUTED, maxWidth: CONTENT_W }));

  // --- footer --------------------------------------------------------------------------------------------------
  rule(PAGE_H - 52);
  text(`${receipt.business.name}${receipt.business.gstin ? ` · GSTIN ${receipt.business.gstin}` : ""}`, M, PAGE_H - 34, { size: 8, color: FAINT });
  text("Computer-generated receipt - no signature required.", PAGE_W - M, PAGE_H - 34, { size: 8, color: FAINT, align: "right" });

  return doc;
}

/** Builds and downloads the receipt PDF (jsPDF loaded only when a receipt is asked for). */
export async function downloadReceiptPdf(receipt: ReceiptDto): Promise<void> {
  (await buildReceiptPdf(receipt)).save(`${receipt.receiptNumber}.pdf`);
}
