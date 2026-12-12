import type { Order } from "./types";
import { PAYMENT_LABEL } from "./types";
import { formatDateTime } from "./format";

const money = (v: number) => "Rp" + new Intl.NumberFormat("id-ID").format(Math.round(v || 0));

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Buka jendela struk 58mm lalu otomatis print. Fallback saat printer BLE tidak tersedia. */
export function printOrder(order: Order): void {
  const rows = order.items
    .map((it) => {
      let html = `<div class="l name">${esc(it.name)}</div>`;
      if (it.note) html += `<div class="l note">* ${esc(it.note)}</div>`;
      html += `<div class="l">${it.qty} x ${money(it.price)} = ${money(it.subtotal)}</div>`;
      return html;
    })
    .join("");

  const isWeb = order.source === "web";
  const payLabel = order.customer_payment === "QRIS" ? "QRIS" : "Tunai";
  const paymentSection = isWeb
    ? `<div class="l">Metode: ${esc(payLabel)}</div>
       <div class="l line"></div>
       <div class="l bold">PENERIMA</div>
       ${order.customer_name ? `<div class="l">Nama: ${esc(order.customer_name)}</div>` : ""}
       ${order.customer_phone ? `<div class="l">WA: ${esc(order.customer_phone)}</div>` : ""}
       ${order.customer_address ? `<div class="l">Alamat: ${esc(order.customer_address)}</div>` : ""}
       ${order.customer_note ? `<div class="l">Catatan: ${esc(order.customer_note)}</div>` : ""}`
    : `<div class="l">Bayar: ${money(order.paid)}</div>
       <div class="l">Kembali: ${money(order.change)}</div>
       <div class="l">Metode: ${esc(PAYMENT_LABEL[order.payment_method])}</div>`;

  const html = `<!doctype html>
<html lang="id"><head><meta charset="utf-8"><title>Struk</title>
<style>
  @page { size: 58mm auto; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 12px; color: #000; }
  .receipt { width: 58mm; padding: 6mm 3mm; }
  .c { text-align: center; }
  .l { text-align: left; padding-left: 4mm; }
  .bold { font-weight: 700; }
  .line { border-top: 1px dashed #000; margin: 4px 0; }
  .solid { border-top: 1px solid #000; margin: 4px 0; }
  .name { font-weight: 700; }
  .note { padding-left: 8mm; }
  .small { font-size: 10px; }
</style></head>
<body>
  <div class="receipt">
    <div class="c"><img src="/logo-dark.png" alt="Logo" style="width: 64px; height: 64px; object-fit: contain;" /></div>
    <div class="c bold">KOPI KIWARI TIKULON</div>
    <div class="c small">Greenland Forest Hill Bogor</div>
    <div class="c line"></div>
    <div class="l">${esc(formatDateTime(order.created_at))}</div>
    <div class="l">${esc(order.code)}</div>
    <div class="l">Kasir: ${esc(order.cashier_name)}</div>
    <div class="l solid"></div>
    ${rows}
    <div class="l solid"></div>
    <div class="l bold">TOTAL  ${money(order.total)}</div>
    ${paymentSection}
    <div class="l line"></div>
    <div class="c bold">Terima kasih sudah ngopi!</div>
    <div class="c small">Simpan struk ini sebagai bukti.</div>
  </div>
  <script>window.onload = function(){ window.print(); };<\/script>
</body></html>`;

  const win = window.open("", "_blank", "width=400,height=600");
  if (!win) {
    alert("Popup diblokir. Izinkan popup untuk mencetak struk, atau gunakan Cetak Bluetooth.");
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
}
