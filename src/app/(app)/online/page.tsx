"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { Order, OrderItem, PaymentMethod } from "@/lib/types";
import { rupiah, formatTime, formatDateTime } from "@/lib/format";
import { useAuth } from "@/components/AuthProvider";
import { printOrder } from "@/lib/print";
import { encodeReceipt, printViaBluetooth } from "@/lib/thermal";

interface WebOrder extends Order {
  items: OrderItem[];
}

type Tab = "pending" | "done";

export default function OnlinePage() {
  const { profile } = useAuth();
  const [tab, setTab] = useState<Tab>("pending");
  const [orders, setOrders] = useState<WebOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<WebOrder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async () => {
    const status = tab === "pending" ? "pending" : undefined;
    let query = supabase
      .from("orders")
      .select("*, items:order_items(*)")
      .eq("source", "web")
      .order("created_at", { ascending: false })
      .limit(100);
    if (status) query = query.eq("status", status);
    else query = query.in("status", ["paid", "void"]);
    const { data } = await query;
    setOrders((data ?? []) as WebOrder[]);
    setLoading(false);
  }, [tab]);

  useEffect(() => {
    setLoading(true);
    load();
    // refresh otomatis tiap 20 detik (untuk menangkap pesanan baru)
    timer.current = setInterval(load, 20000);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [load]);

  async function markDone(order: WebOrder) {
    // Metode bayar mengikuti pilihan pembeli di web (Cash/QRIS).
    const method: PaymentMethod = order.customer_payment === "QRIS" ? "qris" : "cash";
    await supabase
      .from("orders")
      .update({ status: "paid", payment_method: method, paid: order.total, change: 0, cashier_id: profile?.id, cashier_name: profile?.full_name || profile?.email })
      .eq("id", order.id);
    setDetail(null);
    load();
  }

  async function cancel(order: WebOrder) {
    if (!confirm(`Batalkan pesanan ${order.code} dari ${order.customer_name}?`)) return;
    await supabase.from("orders").update({ status: "void" }).eq("id", order.id);
    setDetail(null);
    load();
  }

  async function removeOrder(order: WebOrder) {
    if (!confirm(`Hapus permanen pesanan ${order.code} dari ${order.customer_name}? Data tidak bisa dikembalikan.`)) return;
    await supabase.from("orders").delete().eq("id", order.id);
    setDetail(null);
    load();
  }

  const pendingCount = tab === "pending" ? orders.length : 0;

  return (
    <div className="mx-auto max-w-4xl p-4 md:p-6">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold">Pesanan Online</h1>
          <p className="text-sm text-brown/60">
            {tab === "pending"
              ? `${pendingCount} pesanan menunggu dicetak & dikonfirmasi`
              : "Riwayat pesanan web"}
          </p>
        </div>
        <div className="flex gap-2">
          <TabBtn active={tab === "pending"} onClick={() => setTab("pending")}>
            Menunggu {pendingCount > 0 && <Badge>{pendingCount}</Badge>}
          </TabBtn>
          <TabBtn active={tab === "done"} onClick={() => setTab("done")}>
            Selesai
          </TabBtn>
        </div>
      </div>

      {loading ? (
        <div className="py-16 text-center text-brown/50">Memuat…</div>
      ) : orders.length === 0 ? (
        <div className="card flex flex-col items-center justify-center gap-2 py-16 text-center">
          <span className="text-4xl">📭</span>
          <p className="font-semibold text-brown">
            {tab === "pending" ? "Belum ada pesanan online." : "Belum ada riwayat."}
          </p>
          <p className="text-sm text-brown/60">
            {tab === "pending"
              ? "Pesanan dari web Kiwari Coffee akan muncul di sini otomatis."
              : "Pesanan yang sudah ditandai selesai akan muncul di sini."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {orders.map((o) => (
            <button
              key={o.id}
              onClick={() => setDetail(o)}
              className="card flex w-full items-center gap-3 p-3 text-left transition hover:border-accent"
            >
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-lg ${
                  o.status === "pending" ? "bg-accent/10" : o.status === "void" ? "bg-red-50" : "bg-cream"
                }`}
              >
                {o.status === "pending" ? "🔔" : o.status === "void" ? "🚫" : "✅"}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-bold">{o.customer_name || "Tanpa nama"}</span>
                  <span className="text-xs text-brown/50">{formatTime(o.created_at)}</span>
                </div>
                <p className="truncate text-xs text-brown/60">
                  {o.items?.length ?? 0} item · {o.customer_payment || "Cash"} ·{" "}
                  {o.items?.slice(0, 3).map((it) => it.name).join(", ")}
                  {(o.items?.length ?? 0) > 3 ? "…" : ""}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <span className={`text-sm font-bold ${o.status === "void" ? "text-brown/40 line-through" : ""}`}>
                  {rupiah(o.total)}
                </span>
              </div>
            </button>
          ))}
        </div>
      )}

      {detail && (
        <DetailModal order={detail} onClose={() => setDetail(null)} onDone={markDone} onCancel={cancel} onRemove={removeOrder} />
      )}
    </div>
  );
}

function DetailModal({
  order,
  onClose,
  onDone,
  onCancel,
  onRemove,
}: {
  order: WebOrder;
  onClose: () => void;
  onDone: (o: WebOrder) => void;
  onCancel: (o: WebOrder) => void;
  onRemove: (o: WebOrder) => void;
}) {
  const [printing, setPrinting] = useState(false);
  const [err, setErr] = useState("");

  async function bluetooth() {
    setPrinting(true);
    setErr("");
    const r = await printViaBluetooth(await encodeReceipt(order));
    setPrinting(false);
    if (!r.ok && r.error) setErr(r.error);
  }

  const isPending = order.status === "pending";

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4">
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-white p-5 sm:rounded-2xl">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-bold">{order.code}</h2>
            <p className="text-xs text-brown/60">{formatDateTime(order.created_at)}</p>
          </div>
          <button onClick={onClose} className="text-brown/60 hover:text-ink">✕</button>
        </div>

        {/* Penerima */}
        <div className="mb-3 rounded-lg bg-cream p-3 text-sm">
          <div className="flex justify-between"><span className="text-brown">Nama</span><b>{order.customer_name || "—"}</b></div>
          <div className="flex justify-between"><span className="text-brown">WA</span><span>{order.customer_phone || "—"}</span></div>
          {order.customer_address && (
            <div className="flex justify-between gap-2"><span className="text-brown">Alamat</span><span className="text-right">{order.customer_address}</span></div>
          )}
          {order.customer_note && (
            <div className="flex justify-between gap-2"><span className="text-brown">Catatan</span><span className="text-right">{order.customer_note}</span></div>
          )}
          <div className="flex justify-between"><span className="text-brown">Bayar</span><span>{order.customer_payment === "QRIS" ? "QRIS" : "Tunai"}</span></div>
        </div>

        {/* Item */}
        <ul className="mb-3 divide-y divide-brown/5">
          {order.items?.map((it, i) => (
            <li key={i} className="py-2">
              <div className="flex justify-between text-sm">
                <span className="font-semibold">{it.name}</span>
                <span>{rupiah(it.subtotal)}</span>
              </div>
              <div className="text-xs text-brown/60">
                {it.qty} × {rupiah(it.price)}
                {it.note ? ` · ${it.note}` : ""}
              </div>
            </li>
          ))}
        </ul>

        <div className="mb-3 flex items-center justify-between rounded-lg bg-ink px-3 py-2 text-cream">
          <span className="text-sm">Total</span>
          <span className="font-display text-xl font-bold">{rupiah(order.total)}</span>
        </div>

        {err && <p className="mb-2 text-xs text-red-600">{err}</p>}

        <div className="flex flex-col gap-2">
          <button onClick={bluetooth} disabled={printing} className="btn-primary w-full">
            {printing ? "Menghubungkan…" : "🖨️ Cetak Struk (Bluetooth)"}
          </button>
          <button onClick={() => printOrder(order)} className="btn-ghost w-full">
            Cetak via Dialog Sistem
          </button>

          {isPending ? (
            <button onClick={() => onDone(order)} className="btn-primary mt-1 w-full">
              ✅ Tandai Selesai
            </button>
          ) : null}
          <p className="text-center text-[11px] text-brown/50">
            {isPending
              ? `Pembayaran: ${order.customer_payment === "QRIS" ? "QRIS" : "Tunai"}. Setelah dicetak & dibayar, tandai selesai.`
              : "Pesanan ini sudah diproses."}
          </p>
          <div className="flex gap-2">
            {isPending && (
              <button
                onClick={() => onCancel(order)}
                className="flex-1 rounded-lg border border-brown/20 py-2 text-xs font-semibold text-brown hover:bg-brown/5"
              >
                Batalkan
              </button>
            )}
            <button
              onClick={() => onRemove(order)}
              className="flex-1 rounded-lg border border-red-200 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
            >
              Hapus Pesanan
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function TabBtn({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
        active ? "bg-accent text-white" : "bg-white text-brown hover:bg-brown/5"
      }`}
    >
      {children}
    </button>
  );
}

function Badge({ children }: { children: React.ReactNode }) {
  return (
    <span className="ml-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-white/25 px-1.5 text-xs font-bold text-white">
      {children}
    </span>
  );
}
