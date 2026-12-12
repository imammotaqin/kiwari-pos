import type { Agg, PaymentSlice, TopProduct } from "./reportTypes";

const money = (v: number) => "Rp" + new Intl.NumberFormat("id-ID").format(Math.round(v || 0));

export interface ReportPdfData {
  periodLabel: string;
  summary: { total: number; count: number; avg: number };
  daily: Agg[];
  topProducts: TopProduct[];
  payments: PaymentSlice[];
}

/**
 * Generate laporan penjualan PDF (jsPDF, dimuat dinamis) lalu download.
 */
export async function downloadReportPdf(data: ReportPdfData): Promise<void> {
  const { default: jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });

  const W = doc.internal.pageSize.getWidth();
  const M = 14; // margin
  let y = 20;

  // Header
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("KOPI KIWARI TIKULON", M, y);
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text("Laporan Penjualan · Greenland Forest Hill Bogor", M, y);
  y += 5;
  doc.text(`Periode: ${data.periodLabel}`, M, y);
  y += 5;
  doc.text(
    `Dicetak: ${new Date().toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}`,
    M,
    y
  );
  y += 8;

  // Ringkasan
  doc.setFillColor(245, 236, 220);
  doc.rect(M, y, W - M * 2, 20, "F");
  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.text("Total Omzet", M + 4, y + 6);
  doc.text("Transaksi", M + 60, y + 6);
  doc.text("Rata-rata", M + 105, y + 6);
  doc.setFontSize(13);
  doc.setTextColor(168, 72, 23);
  doc.text(money(data.summary.total), M + 4, y + 13);
  doc.text(String(data.summary.count), M + 60, y + 13);
  doc.text(money(data.summary.avg), M + 105, y + 13);
  doc.setTextColor(0, 0, 0);
  y += 28;

  // Tabel penjualan harian
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.text("Penjualan Harian", M, y);
  y += 3;

  const tableTop = y;
  const colX = [M, M + 70, M + 120, M + 160];
  const colW = [56, 50, 40, 30];
  const rowH = 6;

  const header = ["Tanggal", "Transaksi", "Omzet"];
  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.setFillColor(235, 235, 235);
  doc.rect(M, y, W - M * 2, rowH, "F");
  doc.text(header[0], colX[0] + 1, y + 4);
  doc.text(header[1], colX[1] + 1, y + 4);
  doc.text(header[2], colX[2] + 1, y + 4);
  y += rowH;

  doc.setFont("helvetica", "normal");
  data.daily.forEach((d) => {
    if (y > doc.internal.pageSize.getHeight() - 20) {
      doc.addPage();
      y = 20;
    }
    doc.text(d.label, colX[0] + 1, y + 4);
    doc.text(String(d.count), colX[1] + 1, y + 4);
    doc.text(money(d.total), colX[2] + 1, y + 4);
    y += rowH;
  });
  y += 2;

  // Garis bawah tabel
  doc.setDrawColor(0, 0, 0);
  doc.line(M, tableTop, M, y);
  doc.line(W - M, tableTop, W - M, y);
  doc.line(M, y, W - M, y);
  y += 8;

  // Menu terlaris
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.text("Menu Terlaris", M, y);
  y += 4;
  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.text("Menu", M, y);
  doc.text("Qty", M + 110, y);
  doc.text("Omzet", M + 130, y);
  y += 5;
  doc.setFont("helvetica", "normal");
  data.topProducts.forEach((p, i) => {
    if (y > doc.internal.pageSize.getHeight() - 20) {
      doc.addPage();
      y = 20;
    }
    doc.text(`${i + 1}. ${p.name}`, M, y);
    doc.text(String(p.qty), M + 110, y);
    doc.text(money(p.total), M + 130, y);
    y += 5;
  });
  y += 6;

  // Metode pembayaran
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.text("Metode Pembayaran", M, y);
  y += 4;
  doc.setFontSize(9);
  data.payments.forEach((p) => {
    if (y > doc.internal.pageSize.getHeight() - 20) {
      doc.addPage();
      y = 20;
    }
    doc.setFont("helvetica", "normal");
    doc.text(p.name, M, y);
    doc.text(money(p.value), M + 110, y);
    y += 5;
  });

  doc.save(`laporan-kiwari-${data.periodLabel.replace(/\s+/g, "-").toLowerCase()}.pdf`);
}
