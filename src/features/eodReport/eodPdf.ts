import type { jsPDF } from "jspdf";
import type { CellDef, CellHookData, CellInput, RowInput, UserOptions } from "jspdf-autotable";

/** A cell that also carries its raw number, for the green / red colouring. */
type Cell = CellInput | (CellDef & { value?: number });
import type { EndOfDayReportDto } from "../../api/types";
import { holdText, istDateTime, istTime, legText, percent, periodLabel, reportDate, rs } from "./format";

const label = (value: string) => value.split("_").map((word) => (word ? word[0] + word.slice(1).toLowerCase() : word)).join(" ");

const INK: [number, number, number] = [30, 41, 59];
const MUTED: [number, number, number] = [100, 116, 139];
const RULE: [number, number, number] = [203, 213, 225];
const HEAD: [number, number, number] = [30, 58, 138];
const PROFIT: [number, number, number] = [21, 128, 61];
const LOSS: [number, number, number] = [185, 28, 28];
const MARGIN = 12;

/** Colours a money cell green / red by the sign of the raw value kept on the cell. */
function signColour(data: CellHookData) {
  const raw = (data.cell.raw as { value?: number } | null)?.value;
  if (data.section === "body" && typeof raw === "number" && raw !== 0) data.cell.styles.textColor = raw > 0 ? PROFIT : LOSS;
}
/** Signed amounts carry their value (coloured by sign); plain amounts (capital, charges, max loss) stay ink. */
const money = (value: number | null | undefined, signed = true) => ({ content: rs(value, signed), value: signed ? (value ?? undefined) : undefined, styles: { halign: "right" as const } });

/**
 * Text for the standard PDF fonts (WinAnsi): server text carries ₹, arrows and other glyphs they cannot draw - those
 * came out as letter-spaced garbage. Rupee -> "Rs ", known symbols -> ASCII, anything else outside Latin-1 dropped.
 */
export function pdfText(text: string | null | undefined): string {
  if (!text) return "-";
  return text
    .replace(/₹\s?/g, "Rs ")
    .replace(/[→⟶]/g, "->")
    .replace(/[—–]/g, "-")
    .replace(/·/g, "-")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/…/g, "...")
    .replace(/≥/g, ">=")
    .replace(/≤/g, "<=")
    .replace(/[^\u0020-\u00FF\n]/g, "");
}
const right = (content: string) => ({ content, styles: { halign: "right" as const } });

/**
 * The day report as a standard A4 landscape PDF: header, account and summary, performance, every closed trade (times,
 * quantity, capital, gross, charges, net, return, exit reason) with its legs, open positions, breakdowns and caveats.
 * jsPDF is loaded on demand - only when the user downloads.
 */
export async function buildEodPdf(report: EndOfDayReportDto): Promise<jsPDF> {
  const [{ jsPDF: JsPdf }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new JsPdf({ orientation: "landscape", unit: "mm", format: "a4" });
  const width = doc.internal.pageSize.getWidth();
  const s = report.executiveSummary;
  const p = report.performance;
  const multiDay = (report.period?.days ?? 1) > 1;
  const spanText = report.period ? periodLabel(report.period.from, report.period.to) : reportDate(report.date);
  const when = multiDay ? (iso: string | null | undefined) => istDateTime(iso) : istTime;
  const base: Partial<UserOptions> = {
    margin: { left: MARGIN, right: MARGIN, top: 18, bottom: 16 },
    theme: "grid",
    styles: { fontSize: 8, cellPadding: 1.6, textColor: INK, lineColor: RULE, lineWidth: 0.1, overflow: "linebreak" },
    headStyles: { fillColor: HEAD, textColor: 255, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    didParseCell: signColour,
  };
  let y = 0;
  const after = () => (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y;
  const heading = (text: string, sub?: string) => {
    if (y > doc.internal.pageSize.getHeight() - 40) {
      doc.addPage();
      y = 18;
    }
    doc.setFont("helvetica", "bold").setFontSize(11).setTextColor(...HEAD).text(text, MARGIN, y + 8);
    if (sub) doc.setFont("helvetica", "normal").setFontSize(7.5).setTextColor(...MUTED).text(sub, MARGIN, y + 12.5);
    y += sub ? 14 : 10;
  };
  const table = (options: UserOptions) => {
    autoTable(doc, { ...base, ...options, startY: y });
    y = after() + 2;
  };

  // --- Header band
  doc.setFillColor(...HEAD).rect(0, 0, width, 24, "F");
  doc.setTextColor(255).setFont("helvetica", "bold").setFontSize(16).text(multiDay ? "TradeBuddy - Trading Report" : "TradeBuddy - Daily Trading Report", MARGIN, 11);
  doc.setFont("helvetica", "normal").setFontSize(9).text(pdfText(multiDay ? `Period ${spanText} (${report.period!.days} days)` : `Trading day ${reportDate(report.date)}`), MARGIN, 18);
  doc.text(`Generated ${istDateTime(report.generatedAt ?? new Date().toISOString())} IST`, width - MARGIN, 11, { align: "right" });
  doc.text(`${label(report.executionMode)} mode${report.provisional ? " - PROVISIONAL (not broker-confirmed)" : ""}`, width - MARGIN, 18, { align: "right" });
  y = 26;

  // --- Account + summary
  const a = report.account;
  heading("Account");
  table({
    theme: "plain",
    styles: { ...base.styles, fontSize: 8.5 },
    body: [
      [
        { content: "Account", styles: { fontStyle: "bold", textColor: MUTED } }, pdfText(a.name ?? a.email ?? a.userId),
        { content: "Trader type", styles: { fontStyle: "bold", textColor: MUTED } }, a.traderType ? label(a.traderType) : "Not set",
        { content: "Risk level", styles: { fontStyle: "bold", textColor: MUTED } }, a.riskLevel ? label(a.riskLevel) : "Not set",
      ],
      [
        { content: "Capital", styles: { fontStyle: "bold", textColor: MUTED } }, a.accountCapital ? rs(a.accountCapital) : "Not set",
        { content: "Auto-pilot", styles: { fontStyle: "bold", textColor: MUTED } }, a.autoPilot === undefined ? "-" : a.autoPilot ? "On" : "Off",
        { content: "Email", styles: { fontStyle: "bold", textColor: MUTED } }, a.email ?? "-",
      ],
    ],
  });

  heading("Summary", `Realized = closed ${multiDay ? "in this period" : "today"}, after charges. Unrealized = open positions at the live price${multiDay ? " now" : ""} - not realized, never added in.`);
  const kv = (k: string, v: Cell) => [{ content: k, styles: { fontStyle: "bold" as const, textColor: MUTED } }, v];
  table({
    body: [
      [...kv("Realized net P&L", money(s.realizedNetPnl)), ...kv("Gross P&L", money(p?.grossPnl)), ...kv("Charges", money(p?.charges ?? null, false))],
      [...kv("Trades closed", right(`${s.closedTrades} (${s.wins} won / ${s.losses} lost)`)), ...kv("Win rate", right(percent(p?.winRatePercent ?? null).replace("+", ""))), ...kv("Return on capital", right(percent(p?.returnOnCapitalPercent ?? null)))],
      [...kv(multiDay ? "Trades bought" : "Trades bought today", right(String(p?.entries ?? "-"))), ...kv("Capital used", money(p?.capitalUsed ?? null, false)), ...kv("Average hold", right(holdText(p?.averageHoldMinutes)))],
      [...kv("Average win", money(p?.averageWin)), ...kv("Average loss", money(p?.averageLoss)), ...kv("Profit factor", right(p?.profitFactor === null || p?.profitFactor === undefined ? "-" : p.profitFactor.toFixed(2)))],
      [...kv("Unrealized (open)", money(s.unrealizedPnl)), ...kv("Open positions", right(String(s.openPositions))), ...(multiDay
        ? kv("Trading days", right(`${report.daily?.filter((d) => d.closedTrades > 0).length ?? 0} (${report.daily?.filter((d) => d.closedTrades > 0 && d.netPnl > 0).length ?? 0} green / ${report.daily?.filter((d) => d.closedTrades > 0 && d.netPnl <= 0).length ?? 0} red)`))
        : kv("Daily loss limit used", right(s.riskUtilizationPercent === null ? "-" : `${Math.round(s.riskUtilizationPercent)}% (${rs(s.remainingLossAllowance)} left)`)))],
      [
        ...kv("Best trade", p?.best ? { content: `${p.best.underlyingSymbol} ${label(p.best.strategy)} ${rs(p.best.netPnl, true)}`, value: p.best.netPnl } : "-"),
        ...kv("Worst trade", p?.worst ? { content: `${p.worst.underlyingSymbol} ${label(p.worst.strategy)} ${rs(p.worst.netPnl, true)}`, value: p.worst.netPnl } : "-"),
        ...kv("Recommendations", right(`${s.recommendations} (${s.actionable} actionable, ${s.actedUpon} acted on)`)),
      ],
    ],
    columnStyles: { 0: { cellWidth: 34 }, 2: { cellWidth: 30 }, 4: { cellWidth: 34 } },
  });

  // --- Day by day (period reports)
  if (multiDay && report.daily?.length) {
    heading("Day by day", "Realized results for each day with activity.");
    table({
      head: [["Day", "Closed", "Won", "Lost", "Bought", "Gross", "Charges", "Net P&L", "Cumulative"]],
      body: report.daily.reduce<{ rows: RowInput[]; total: number }>(
        (acc, d) => {
          acc.total += d.netPnl;
          acc.rows.push([reportDate(d.date), right(String(d.closedTrades)), right(String(d.wins)), right(String(d.losses)), right(String(d.entries)), money(d.grossPnl), money(d.charges, false), { ...money(d.netPnl), styles: { halign: "right", fontStyle: "bold" } }, money(Math.round(acc.total * 100) / 100)]);
          return acc;
        },
        { rows: [], total: 0 },
      ).rows,
    });
  }

  // --- Closed trades
  heading(`Closed trades (${report.ledger.length})${multiDay ? " - in this period" : ""}`, "Times IST. Capital = margin at entry (credit) or premium paid (debit). Return = net / capital.");
  if (report.ledger.length === 0) table({ theme: "plain", body: [["No trades closed on this day."]] });
  else
    table({
      head: [["#", "Symbol", "Strategy", "In", "Out", "Held", "Qty", "Type", "Capital", "Gross", "Charges", "Net P&L", "Return", "Exit reason"]],
      body: report.ledger.map((row, i) => [
        String(i + 1),
        { content: row.underlyingSymbol, styles: { fontStyle: "bold" } },
        label(row.strategy) + (row.source && row.lockKind === "LEG" ? `\n(${label(row.source)})` : ""),
        when(row.enteredAt),
        when(row.exitedAt),
        holdText(row.holdMinutes),
        right(row.quantity !== undefined ? `${row.quantity}${row.lots ? ` (${row.lots}x${row.lotSize})` : ""}` : "-"),
        row.entryType ? label(row.entryType) : "-",
        money(row.capitalUsed ?? null, false),
        money(row.grossPnl ?? null),
        money(row.charges ?? null, false),
        { ...money(row.realizedNet), styles: { halign: "right", fontStyle: "bold" } },
        { content: percent(row.returnPercent), value: row.returnPercent ?? undefined, styles: { halign: "right" } },
        pdfText(row.exitReason),
      ]),
      foot: [["", "Total", "", "", "", "", "", "", money(report.ledger.reduce((t, r) => t + (r.capitalUsed ?? 0), 0), false), money(p?.grossPnl ?? null), money(p?.charges ?? null, false), money(s.realizedNetPnl), right(percent(p?.returnOnCapitalPercent ?? null)), ""]],
      footStyles: { fillColor: [241, 245, 249], textColor: INK, fontStyle: "bold" },
      showFoot: "lastPage",
      columnStyles: { 0: { cellWidth: 7 }, 13: { cellWidth: 52 } },
    });

  // --- Legs of every trade
  const withLegs = [...report.ledger, ...report.openPositions].filter((row) => row.legs?.length);
  if (withLegs.length) {
    heading("Contracts", "Each leg's price per unit at entry, and at exit for closed trades. Peak / worst = best and worst P&L seen while held.");
    table({
      head: [["Trade", "Leg", "Expiry", "Entry", "Exit", "Spot at entry", "Peak / worst", "Score", "Why it was bought"]],
      body: withLegs.flatMap((row) =>
        row.legs!.map((leg, i) => [
          i === 0 ? { content: `${row.underlyingSymbol} ${label(row.strategy)}${row.state === "OPEN" ? " (open)" : ""}`, rowSpan: row.legs!.length, styles: { fontStyle: "bold" } } : null,
          legText(leg, "->").split(" @ ")[0],
          leg.expiry ?? "-",
          right(leg.entryPrice === null ? "-" : leg.entryPrice.toLocaleString("en-IN", { maximumFractionDigits: 2 })),
          right(leg.exitPrice === null ? "-" : leg.exitPrice.toLocaleString("en-IN", { maximumFractionDigits: 2 })),
          ...(i === 0
            ? [
                { content: row.spotAtEntry ? row.spotAtEntry.toLocaleString("en-IN") : "-", rowSpan: row.legs!.length, styles: { halign: "right" as const } },
                { content: `${rs(row.peakPnl ?? null, true)} / ${rs(row.troughPnl ?? null, true)}`, rowSpan: row.legs!.length },
                { content: row.score === null || row.score === undefined ? "-" : `${Math.round(row.score)}${row.confidence ? ` ${label(row.confidence)}` : ""}`, rowSpan: row.legs!.length },
                { content: pdfText(row.entryReason), rowSpan: row.legs!.length },
              ]
            : []),
        ].filter((cell) => cell !== null) as RowInput),
      ),
      columnStyles: { 0: { cellWidth: 40 }, 8: { cellWidth: 70 } },
    });
  }

  // --- Open positions
  heading(`Open positions (${report.openPositions.length})`, "Marked at the live price after spread - not realized until closed.");
  if (report.openPositions.length === 0) table({ theme: "plain", body: [["No open positions."]] });
  else
    table({
      head: [["Symbol", "Strategy", "Bought", "Held", "Qty", "Expiry", "Capital", "Max loss", "Unrealized", "Return"]],
      body: report.openPositions.map((row) => [
        { content: row.underlyingSymbol, styles: { fontStyle: "bold" } },
        label(row.strategy),
        istDateTime(row.enteredAt),
        holdText(row.holdMinutes),
        right(row.quantity !== undefined ? String(row.quantity) : "-"),
        row.expiry ?? "-",
        money(row.capitalUsed ?? null, false),
        money(row.maxLoss ?? null, false),
        { ...money(row.unrealizedPnl), styles: { halign: "right", fontStyle: "bold" } },
        { content: percent(row.returnPercent), value: row.returnPercent ?? undefined, styles: { halign: "right" } },
      ]),
    });

  // --- Breakdowns side by side
  if (p && (p.byStrategy.length || p.bySymbol.length)) {
    heading("Breakdown of closed trades");
    const startY = y;
    const half = (width - 2 * MARGIN - 6) / 2;
    const breakdown = (title: string, rows: typeof p.byStrategy, left: number, name = (key: string) => key) => {
      autoTable(doc, {
        ...base,
        startY,
        margin: { left, right: width - left - half },
        tableWidth: half,
        head: [[title, "Trades", "Won", "Net P&L"]],
        body: rows.map((b) => [name(b.key), right(String(b.trades)), right(String(b.wins)), money(b.netPnl)]),
      });
      return after();
    };
    const end1 = breakdown("Strategy", p.byStrategy, MARGIN, label);
    const end2 = breakdown("Symbol", p.bySymbol, MARGIN + half + 6);
    y = Math.max(end1, end2) + 2;
  }

  // --- Health + caveats
  heading("Data quality and caveats");
  table({
    theme: "plain",
    styles: { ...base.styles, textColor: MUTED },
    body: [
      [report.health.brokerReconciled ? "Reconciled with the broker." : "Not reconciled with the broker - internal records only."],
      ...(report.health.openUnavailable > 0 ? [[`${report.health.openUnavailable} open position(s) had no live price.`]] : []),
      ...report.health.feedIssues.map((issue) => [pdfText(issue)]),
      [`${report.missedOpportunities} missed opportunit${report.missedOpportunities === 1 ? "y" : "ies"} recorded.`],
      ...report.caveats.map((caveat) => [`- ${pdfText(caveat)}`]),
    ],
  });

  // --- Footer on every page
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    const h = doc.internal.pageSize.getHeight();
    doc.setDrawColor(...RULE).line(MARGIN, h - 10, width - MARGIN, h - 10);
    doc.setFont("helvetica", "normal").setFontSize(7).setTextColor(...MUTED);
    doc.text(pdfText(`TradeBuddy ${multiDay ? "trading report" : "daily report"} - ${spanText} - ${report.account.name ?? report.account.email ?? ""}`), MARGIN, h - 6);
    doc.text(`Page ${page} of ${pages}`, width - MARGIN, h - 6, { align: "right" });
  }
  return doc;
}

/** Builds the PDF and saves it as tradebuddy-day-report-<date>.pdf, or tradebuddy-report-<from>-to-<to>.pdf for a period. */
export async function downloadEodPdf(report: EndOfDayReportDto): Promise<void> {
  const doc = await buildEodPdf(report);
  const p = report.period;
  doc.save(p && p.from !== p.to ? `tradebuddy-report-${p.from}-to-${p.to}.pdf` : `tradebuddy-day-report-${report.date}.pdf`);
}

