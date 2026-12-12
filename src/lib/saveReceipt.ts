import type { Order } from "./types";
import { PAYMENT_LABEL } from "./types";
import { formatDateTime } from "./format";

const money = (v: number) => "Rp" + new Intl.NumberFormat("id-ID").format(Math.round(v || 0));

/**
 * Render struk 58mm ke canvas, lalu simpan sebagai JPEG.
 * Dipakai untuk backup struk ke HP/laptop/tablet.
 */
export async function saveReceiptAsJpeg(order: Order): Promise<void> {
  const scale = 2; // resolusi 2x biar tajam
  const widthPx = 384; // 58mm @ ~168 dpi
  const pad = 16;
  const inner = widthPx - pad * 2;

  const font = (weight: string, size: number) => `${weight} ${size}px "DM Sans", Arial, sans-serif`;
  const fontSize = (f: string) => {
    const m = String(f).match(/(\d+(?:\.\d+)?)px/);
    return m ? parseFloat(m[1]) : 12;
  };

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const measure = document.createElement("canvas").getContext("2d")!;

  const wrap = (text: string, f: string, maxWidth: number): string[] => {
    measure.font = f;
    const words = String(text == null ? "" : text).split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let cur = "";
    words.forEach((w) => {
      const test = cur ? cur + " " + w : w;
      if (measure.measureText(test).width <= maxWidth || !cur) cur = test;
      else {
        lines.push(cur);
        cur = w;
      }
    });
    if (cur) lines.push(cur);
    return lines.length ? lines : [""];
  };

  // Pass 1: hitung tinggi
  let y = 20;
  const lineH = (f: string) => Math.round(fontSize(f) * 1.4);
  const drawLine = (text: string, f: string, align: "left" | "center" = "left", indent = 0) => {
    const maxWidth = inner - indent;
    const lines = wrap(text, f, maxWidth);
    lines.forEach((_, i) => (y += lineH(f)));
  };
  const gap = (px: number) => (y += px);

  // logo (64px tinggi + margin)
  y += 64 + 10;
  drawLine("KOPI KIWARI TIKULON", font("800", 20), "center");
  drawLine("Greenland Forest Hill Bogor", font("400", 12), "center");
  gap(6);
  drawLine("=".repeat(34), font("400", 12), "left");
  drawLine(formatDateTime(order.created_at), font("400", 13), "left", 12);
  drawLine(order.code, font("700", 13), "left", 12);
  drawLine("Kasir: " + order.cashier_name, font("400", 13), "left", 12);
  drawLine("-".repeat(34), font("400", 12), "left");
  order.items.forEach((it) => {
    drawLine(it.name, font("700", 15), "left", 12);
    if (it.note) drawLine("* " + it.note, font("400", 12), "left", 12);
    drawLine(`${it.qty} x ${money(it.price)} = ${money(it.subtotal)}`, font("400", 13), "left", 12);
  });
  drawLine("-".repeat(34), font("400", 12), "left");
  drawLine("TOTAL  " + money(order.total), font("800", 18), "left", 12);

  if (order.source === "web") {
    const payLabel = order.customer_payment === "QRIS" ? "QRIS" : "Tunai";
    drawLine("Metode: " + payLabel, font("400", 13), "left", 12);
    drawLine("-".repeat(34), font("400", 12), "left");
    drawLine("PENERIMA", font("800", 13), "left", 12);
    if (order.customer_name) drawLine("Nama: " + order.customer_name, font("400", 13), "left", 12);
    if (order.customer_phone) drawLine("WA: " + order.customer_phone, font("400", 13), "left", 12);
    if (order.customer_address) drawLine("Alamat: " + order.customer_address, font("400", 13), "left", 12);
    if (order.customer_note) drawLine("Catatan: " + order.customer_note, font("400", 13), "left", 12);
  } else {
    drawLine("Bayar: " + money(order.paid), font("400", 13), "left", 12);
    drawLine("Kembali: " + money(order.change), font("400", 13), "left", 12);
    drawLine("Metode: " + PAYMENT_LABEL[order.payment_method], font("400", 13), "left", 12);
  }
  gap(8);
  drawLine("Terima kasih sudah ngopi!", font("800", 13), "center");
  drawLine("Simpan struk ini sebagai bukti.", font("400", 11), "center");
  y += 20;

  const height = Math.ceil(y);

  // Pass 2: render
  canvas.width = widthPx * scale;
  canvas.height = height * scale;
  const c = canvas.getContext("2d")!;
  c.scale(scale, scale);
  c.fillStyle = "#fff";
  c.fillRect(0, 0, widthPx, height);
  c.fillStyle = "#000";
  c.textBaseline = "alphabetic";

  let cy = 20;
  const paint = (text: string, f: string, align: "left" | "center" = "left", indent = 0) => {
    c.font = f;
    c.textAlign = align;
    const x = align === "center" ? widthPx / 2 : pad + indent;
    const maxWidth = inner - indent;
    wrap(text, f, maxWidth).forEach((ln) => {
      c.fillText(ln, x, cy);
      cy += lineH(f);
    });
  };

  // logo
  try {
    const img = new Image();
    img.src = "/logo-dark.png";
    await new Promise<void>((res) => (img.onload = () => res()));
    const lw = 64;
    c.drawImage(img, (widthPx - lw) / 2, cy, lw, lw);
  } catch {
    /* tanpa logo */
  }
  cy += 64 + 10;

  paint("KOPI KIWARI TIKULON", font("800", 20), "center");
  paint("Greenland Forest Hill Bogor", font("400", 12), "center");
  cy += 6;
  paint("=".repeat(34), font("400", 12), "left");
  paint(formatDateTime(order.created_at), font("400", 13), "left", 12);
  paint(order.code, font("700", 13), "left", 12);
  paint("Kasir: " + order.cashier_name, font("400", 13), "left", 12);
  paint("-".repeat(34), font("400", 12), "left");
  order.items.forEach((it) => {
    paint(it.name, font("700", 15), "left", 12);
    if (it.note) paint("* " + it.note, font("400", 12), "left", 12);
    paint(`${it.qty} x ${money(it.price)} = ${money(it.subtotal)}`, font("400", 13), "left", 12);
  });
  paint("-".repeat(34), font("400", 12), "left");
  paint("TOTAL  " + money(order.total), font("800", 18), "left", 12);

  if (order.source === "web") {
    const payLabel = order.customer_payment === "QRIS" ? "QRIS" : "Tunai";
    paint("Metode: " + payLabel, font("400", 13), "left", 12);
    paint("-".repeat(34), font("400", 12), "left");
    paint("PENERIMA", font("800", 13), "left", 12);
    if (order.customer_name) paint("Nama: " + order.customer_name, font("400", 13), "left", 12);
    if (order.customer_phone) paint("WA: " + order.customer_phone, font("400", 13), "left", 12);
    if (order.customer_address) paint("Alamat: " + order.customer_address, font("400", 13), "left", 12);
    if (order.customer_note) paint("Catatan: " + order.customer_note, font("400", 13), "left", 12);
  } else {
    paint("Bayar: " + money(order.paid), font("400", 13), "left", 12);
    paint("Kembali: " + money(order.change), font("400", 13), "left", 12);
    paint("Metode: " + PAYMENT_LABEL[order.payment_method], font("400", 13), "left", 12);
  }
  cy += 8;
  paint("Terima kasih sudah ngopi!", font("800", 13), "center");
  paint("Simpan struk ini sebagai bukti.", font("400", 11), "center");

  // Download JPEG
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.95));
  if (!blob) return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `struk-${order.code.toLowerCase()}.jpg`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
