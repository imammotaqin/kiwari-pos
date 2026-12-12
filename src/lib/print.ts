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
      let html = `<div class="name">${esc(it.name)}</div>`;
      if (it.note) html += `<div class="note">* ${esc(it.note)}</div>`;
      html += `<div class="row"><span>${it.qty} x ${money(it.price)}</span><span>${money(
        it.subtotal
      )}</span></div>`;
      return html;
    })
    .join("");

  const isWeb = order.source === "web";
  const payLabel = order.customer_payment === "QRIS" ? "QRIS" : "Tunai";
  const paymentSection = isWeb
    ? `<div class="row"><span>Metode</span><span>${esc(payLabel)}</span></div>
       <div class="line"></div>
       <div class="bold">PENERIMA</div>
       ${order.customer_name ? `<div>Nama : ${esc(order.customer_name)}</div>` : ""}
       ${order.customer_phone ? `<div>WA : ${esc(order.customer_phone)}</div>` : ""}
       ${order.customer_address ? `<div>Alamat : ${esc(order.customer_address)}</div>` : ""}
       ${order.customer_note ? `<div>Catatan : ${esc(order.customer_note)}</div>` : ""}`
    : `<div class="row"><span>Bayar</span><span>${money(order.paid)}</span></div>
       <div class="row"><span>Kembali</span><span>${money(order.change)}</span></div>
       <div class="row"><span>Metode</span><span>${esc(PAYMENT_LABEL[order.payment_method])}</span></div>`;

  const html = `<!doctype html>
<html lang="id"><head><meta charset="utf-8"><title>Struk</title>
<style>
  @page { size: 58mm auto; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 12px; color: #000; }
  .receipt { width: 58mm; padding: 6mm 3mm; }
  .c { text-align: center; }
  .bold { font-weight: 700; }
  .line { border-top: 1px dashed #000; margin: 4px 0; }
  .solid { border-top: 1px solid #000; margin: 4px 0; }
  .row { display: flex; justify-content: space-between; }
  .name { font-weight: 700; }
  .note { padding-left: 6px; }
  .small { font-size: 10px; }
</style></head>
<body>
  <div class="receipt">
    <div class="c"><img src="/logo-dark.png" alt="Logo" style="width: 96px; height: 96px; object-fit: contain;" /></div>
    <div class="c bold">KOPI KIWARI TIKULON</div>
    <div class="c small">Greenland Forest Hill Bogor</div>
    <div class="line"></div>
    <div class="row"><span>${esc(formatDateTime(order.created_at))}</span><span>${esc(order.code)}</span></div>
    <div>Kasir : ${esc(order.cashier_name)}</div>
    <div class="solid"></div>
    ${rows}
    <div class="solid"></div>
    <div class="row bold"><span>TOTAL</span><span>${money(order.total)}</span></div>
    ${paymentSection}
    <div class="line"></div>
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
