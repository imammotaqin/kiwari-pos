"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { Order, OrderItem } from "@/lib/types";
import { PAYMENT_LABEL } from "@/lib/types";
import { rupiah, formatDateTime, todayJakarta } from "@/lib/format";
import { useAuth } from "@/components/AuthProvider";
import { saveReceiptAsJpeg } from "@/lib/saveReceipt";
import { encodeReceipt, printViaBluetooth } from "@/lib/thermal";

interface OrderRow extends Order {
  items: OrderItem[];
}

export default function TransaksiPage() {
  const { profile } = useAuth();
  const isOwner = profile?.role === "owner";
  const [date, setDate] = useState(todayJakarta());
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<OrderRow | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const start = date + "T00:00:00+07:00";
    const end = date + "T23:59:59+07:00";
    const { data } = await supabase
      .from("orders")
      .select("*, items:order_items(*)")
      .gte("created_at", start)
      .lte("created_at", end)
      .order("created_at", { ascending: false });
    setOrders((data ?? []) as OrderRow[]);
    setLoading(false);
  }, [date]);

  useEffect(() => {
    load();
  }, [load]);

  async function voidOrder(o: OrderRow) {
    if (!isOwner) return;
    if (!confirm(`Void transaksi ${o.code}?`)) return;
    await supabase.from("orders").update({ status: "void" }).eq("id", o.id);
    load();
  }

  const total = orders.filter((o) => o.status === "paid").reduce((s, o) => s + o.total, 0);
  const count = orders.filter((o) => o.status === "paid").length;

  return (
    <div className="mx-auto max-w-4xl p-4 md:p-6">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold">Transaksi</h1>
          <p className="text-sm text-brown/60">
            {count} transaksi · total {rupiah(total)}
          </p>
        </div>
        <div>
          <label className="label">Tanggal</label>
          <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
      </div>

      <div className="card divide-y divide-brown/5">
        {loading ? (
          <div className="p-6 text-center text-brown/50">Memuat…</div>
        ) : orders.length === 0 ? (
          <div className="p-6 text-center text-brown/50">Belum ada transaksi di tanggal ini.</div>
        ) : (
          orders.map((o) => (
            <div key={o.id} className="flex items-center gap-3 p-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold">{o.code}</span>
                  {o.status === "void" ? (
                    <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700">VOID</span>
                  ) : (
                    <span className="rounded bg-cream px-1.5 py-0.5 text-[10px] font-semibold text-brown">{PAYMENT_LABEL[o.payment_method]}</span>
                  )}
                </div>
                <p className="text-xs text-brown/60">
                  {formatDateTime(o.created_at)} · {o.cashier_name} · {o.items?.length ?? 0} item
                </p>
              </div>
              <span className={`text-sm font-bold ${o.status === "void" ? "text-brown/40 line-through" : ""}`}>{rupiah(o.total)}</span>
              <div className="flex shrink-0 gap-1">
                <IconBtn onClick={() => setDetail(o)} title="Lihat">👁️</IconBtn>
                {isOwner && o.status === "paid" && (
                  <IconBtn onClick={() => voidOrder(o)} title="Void">🚫</IconBtn>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {detail && (
        <DetailModal order={detail} onClose={() => setDetail(null)} />
      )}
    </div>
  );
}

function DetailModal({ order, onClose }: { order: OrderRow; onClose: () => void }) {
  const [printing, setPrinting] = useState(false);
  const [err, setErr] = useState("");

  async function bluetooth() {
    setPrinting(true);
    setErr("");
    const r = await printViaBluetooth(await encodeReceipt(order));
    setPrinting(false);
    if (!r.ok && r.error) setErr(r.error);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4">
      <div className="w-full max-w-md rounded-t-2xl bg-white p-5 sm:rounded-2xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-lg font-bold">{order.code}</h2>
          <button onClick={onClose} className="text-brown/60 hover:text-ink">✕</button>
        </div>
        <p className="mb-3 text-xs text-brown/60">
          {formatDateTime(order.created_at)} · Kasir {order.cashier_name} · {PAYMENT_LABEL[order.payment_method]}
        </p>
        <ul className="mb-3 divide-y divide-brown/5">
          {order.items?.map((it, i) => (
            <li key={i} className="flex justify-between py-2 text-sm">
              <span>{it.qty}× {it.name}</span>
              <span className="font-semibold">{rupiah(it.subtotal)}</span>
            </li>
          ))}
        </ul>
        <div className="mb-3 space-y-1 rounded-lg bg-cream p-3 text-sm">
          <div className="flex justify-between"><span>Total</span><b>{rupiah(order.total)}</b></div>
          <div className="flex justify-between"><span>Bayar</span><span>{rupiah(order.paid)}</span></div>
          <div className="flex justify-between"><span>Kembali</span><span>{rupiah(order.change)}</span></div>
        </div>
        {err && <p className="mb-2 text-xs text-red-600">{err}</p>}
        <div className="flex flex-col gap-2">
          <button onClick={bluetooth} disabled={printing} className="btn-primary w-full">
            {printing ? "Menghubungkan…" : "🖨️ Cetak Ulang (Bluetooth)"}
          </button>
          <button onClick={() => saveReceiptAsJpeg(order)} className="btn-ghost w-full">💾 Simpan Struk (JPEG)</button>
        </div>
      </div>
    </div>
  );
}

function IconBtn({ onClick, title, children }: { onClick: () => void; title: string; children: React.ReactNode }) {
  return (
    <button onClick={onClick} title={title} className="flex h-8 w-8 items-center justify-center rounded-md border border-brown/15 text-sm hover:bg-brown/5">
      {children}
    </button>
  );
}
