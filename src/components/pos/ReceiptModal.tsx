"use client";

import { useState } from "react";
import type { Order } from "@/lib/types";
import { PAYMENT_LABEL } from "@/lib/types";
import { rupiah, formatDateTime } from "@/lib/format";
import { encodeReceipt, printViaBluetooth } from "@/lib/thermal";
import { printOrder } from "@/lib/print";

interface Props {
  order: Order;
  onClose: () => void;
}

export function ReceiptModal({ order, onClose }: Props) {
  const [printing, setPrinting] = useState(false);
  const [printError, setPrintError] = useState("");

  async function handleBluetoothPrint() {
    setPrinting(true);
    setPrintError("");
    const bytes = await encodeReceipt(order);
    const result = await printViaBluetooth(bytes);
    setPrinting(false);
    if (!result.ok && result.error) setPrintError(result.error);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4">
      <div className="w-full max-w-md rounded-t-2xl bg-white p-5 sm:rounded-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-lg font-bold">Struk</h2>
          <button onClick={onClose} className="text-brown/60 hover:text-ink" aria-label="Tutup">
            ✕
          </button>
        </div>

        {/* Preview struk */}
        <div className="mb-4 overflow-hidden rounded-lg border border-brown/10">
          <ReceiptPreview order={order} />
        </div>

        {printError && (
          <div className="mb-3 rounded-lg border border-red-200 bg-red-50 p-2 text-xs text-red-700">
            {printError}
          </div>
        )}

        <div className="flex flex-col gap-2">
          <button onClick={handleBluetoothPrint} disabled={printing} className="btn-primary w-full">
            {printing ? "Menghubungkan printer…" : "🖨️ Cetak ke Printer Bluetooth"}
          </button>
          <button onClick={() => printOrder(order)} className="btn-ghost w-full">
            Cetak via Dialog Sistem
          </button>
          <button onClick={onClose} className="btn-ghost w-full">
            Selesai (transaksi baru)
          </button>
        </div>
        <p className="mt-3 text-center text-[11px] text-brown/60">
          Cetak Bluetooth hanya di Chrome/Edge Android. Printer harus menyala & belum ter-pair ke HP lain.
        </p>
      </div>
    </div>
  );
}

function ReceiptPreview({ order }: { order: Order }) {
  const W = 32;
  const pad = (s: string, w: number) => {
    const v = [...s];
    return v.length >= w ? s.slice(0, w) : s + " ".repeat(w - v.length);
  };
  const pair = (l: string, r: string) => {
    const rl = [...r].length;
    const ll = [...l].length;
    return l + " ".repeat(Math.max(1, W - rl - ll)) + r;
  };
  const money = (v: number) => "Rp" + new Intl.NumberFormat("id-ID").format(Math.round(v || 0));

  return (
    <div className="bg-white px-3 py-4 font-mono text-[11px] leading-relaxed text-black">
      <div className="mb-1 flex justify-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-dark.png" alt="Logo Kiwari" className="h-20 w-20 object-contain" />
      </div>
      <div className="text-center font-bold">
        <div>KOPI KIWARI TIKULON</div>
        <div className="font-normal">Greenland Forest Hill Bogor</div>
        <div>{"=".repeat(W)}</div>
      </div>
      <div className="whitespace-pre-wrap break-words">
        {pad(formatDateTime(order.created_at), 20)} {order.code}
      </div>
      <div>Kasir : {order.cashier_name}</div>
      <div>{"-".repeat(W)}</div>
      {order.items.map((item, i) => (
        <div key={i} className="mb-1">
          <div className="font-bold">{item.name}</div>
          {item.note && <div>  * {item.note}</div>}
          <div>
            {pair(`  ${item.qty} x ${money(item.price)}`, money(item.subtotal))}
          </div>
        </div>
      ))}
      <div>{"-".repeat(W)}</div>
      <div className="font-bold">{pair("TOTAL", money(order.total))}</div>
      <div>{pair("Bayar", money(order.paid))}</div>
      <div>{pair("Kembali", money(order.change))}</div>
      <div>{pair("Metode", PAYMENT_LABEL[order.payment_method])}</div>
      <div className="mt-2 text-center">
        <div>Terima kasih sudah ngopi!</div>
      </div>
    </div>
  );
}


