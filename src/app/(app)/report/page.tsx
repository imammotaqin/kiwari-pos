"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { supabase } from "@/lib/supabase";
import { rupiah, rupiahShort, jakartaDateKey, lastDayKeys, keyToLabel, monthKeys } from "@/lib/format";
import { PAYMENT_LABEL, type PaymentMethod } from "@/lib/types";
import { downloadReportPdf } from "@/lib/reportPdf";

type Period = "7d" | "30d" | "month";

interface Agg {
  date: string;
  label: string;
  total: number;
  count: number;
}

const COLORS = ["#a84817", "#4b3024", "#c9804d", "#8a6d54", "#d9b48a"];

export default function ReportPage() {
  const [period, setPeriod] = useState<Period>("7d");
  const [daily, setDaily] = useState<Agg[]>([]);
  const [topProducts, setTopProducts] = useState<{ name: string; qty: number; total: number }[]>([]);
  const [payments, setPayments] = useState<{ name: string; value: number }[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);

    const now = new Date();
    const start = new Date(now);
    if (period === "7d") start.setDate(now.getDate() - 6);
    else if (period === "30d") start.setDate(now.getDate() - 29);
    else start.setDate(1); // awal bulan ini

    start.setHours(0, 0, 0, 0);
    const startIso = start.toISOString();

    const { data: orders } = await supabase
      .from("orders")
      .select("id, total, payment_method, created_at")
      .eq("status", "paid")
      .gte("created_at", startIso)
      .order("created_at", { ascending: true });

    const { data: items } = await supabase
      .from("order_items")
      .select("name, qty, subtotal, orders!inner(created_at, status)")
      .gte("orders.created_at", startIso)
      .eq("orders.status", "paid");

    // Agregasi harian (kunci tanggal Jakarta)
    const dayKeys = period === "7d" ? lastDayKeys(7) : period === "30d" ? lastDayKeys(30) : monthKeys();
    const byDate = new Map<string, Agg>();
    const days: Agg[] = dayKeys.map((key) => {
      const agg: Agg = { date: key, label: keyToLabel(key), total: 0, count: 0 };
      byDate.set(key, agg);
      return agg;
    });

    (orders ?? []).forEach((o) => {
      const key = jakartaDateKey(o.created_at);
      const bucket = byDate.get(key);
      if (bucket) {
        bucket.total += o.total;
        bucket.count += 1;
      }
    });

    // Produk terlaris
    const prodMap = new Map<string, { qty: number; total: number }>();
    (items ?? []).forEach((it) => {
      const cur = prodMap.get(it.name) ?? { qty: 0, total: 0 };
      cur.qty += it.qty;
      cur.total += it.subtotal;
      prodMap.set(it.name, cur);
    });
    const top = Array.from(prodMap.entries())
      .map(([name, v]) => ({ name, qty: v.qty, total: v.total }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 6);

    // Metode pembayaran
    const payMap = new Map<PaymentMethod, number>();
    (orders ?? []).forEach((o) => {
      payMap.set(o.payment_method, (payMap.get(o.payment_method) ?? 0) + o.total);
    });
    const payData = Array.from(payMap.entries()).map(([m, v]) => ({ name: PAYMENT_LABEL[m], value: v }));

    setDaily(days);
    setTopProducts(top);
    setPayments(payData);
    setLoading(false);
  }, [period]);

  useEffect(() => {
    load();
  }, [load]);

  const summary = useMemo(() => {
    const total = daily.reduce((s, d) => s + d.total, 0);
    const count = daily.reduce((s, d) => s + d.count, 0);
    const avg = count ? total / count : 0;
    const best = daily.reduce((m, d) => (d.total > m.total ? d : m), daily[0] ?? { total: 0 });
    return { total, count, avg, best };
  }, [daily]);

  const periodLabel = period === "7d" ? "7 Hari" : period === "30d" ? "30 Hari" : "Bulan Ini";

  function handleDownloadPdf() {
    downloadReportPdf({
      periodLabel,
      summary: { total: summary.total, count: summary.count, avg: summary.avg },
      daily,
      topProducts,
      payments,
    });
  }

  return (
    <div className="mx-auto max-w-5xl p-4 md:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold">Laporan Penjualan</h1>
          <p className="text-sm text-brown/60">Omzet, tren & menu terlaris</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleDownloadPdf}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-accent/40 bg-accent px-4 py-1.5 text-sm font-semibold text-white transition hover:bg-accent/90 disabled:opacity-50"
          >
            📄 Download PDF
          </button>
          {(["7d", "30d", "month"] as Period[]).map((p) => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                period === p ? "bg-accent text-white" : "bg-white text-brown hover:bg-brown/5"
              }`}
            >
              {p === "7d" ? "7 hari" : p === "30d" ? "30 hari" : "Bulan ini"}
            </button>
          ))}
        </div>
      </div>

      {/* Ringkasan */}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Total Omzet" value={rupiah(summary.total)} />
        <Stat label="Jumlah Transaksi" value={String(summary.count)} />
        <Stat label="Rata-rata / Transaksi" value={rupiah(summary.avg)} />
        <Stat label="Hari Terbaik" value={summary.best.total ? rupiahShort(summary.best.total) : "—"} sub={summary.best.label} />
      </div>

      {loading ? (
        <div className="py-16 text-center text-brown/50">Memuat laporan…</div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="card p-4">
            <h2 className="mb-3 font-display font-bold">Tren Omzet Harian</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={daily} margin={{ left: 0, right: 8, top: 4 }}>
                  <defs>
                    <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#a84817" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="#a84817" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e8ddca" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                  <YAxis tickFormatter={(v) => rupiahShort(Number(v))} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={46} />
                  <Tooltip formatter={(v) => [rupiah(Number(v)), "Omzet"]} />
                  <Area type="monotone" dataKey="total" stroke="#a84817" strokeWidth={2} fill="url(#g)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="card p-4">
            <h2 className="mb-3 font-display font-bold">Menu Terlaris</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topProducts} layout="vertical" margin={{ left: 0, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e8ddca" horizontal={false} />
                  <XAxis type="number" tickFormatter={(v) => rupiahShort(Number(v))} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                  <YAxis type="category" dataKey="name" width={100} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                  <Tooltip formatter={(v) => [rupiah(Number(v)), "Omzet"]} />
                  <Bar dataKey="total" fill="#a84817" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="card p-4">
            <h2 className="mb-3 font-display font-bold">Metode Pembayaran</h2>
            {payments.length === 0 ? (
              <div className="flex h-64 items-center justify-center text-sm text-brown/50">Belum ada data</div>
            ) : (
              <div className="flex h-64 items-center">
                <div className="h-full w-1/2">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={payments} dataKey="value" nameKey="name" innerRadius={50} outerRadius={80} paddingAngle={3}>
                        {payments.map((_, i) => (
                          <Cell key={i} fill={COLORS[i % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(v) => rupiah(Number(v))} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="w-1/2 space-y-2">
                  {payments.map((p, i) => (
                    <li key={i} className="flex items-center gap-2 text-sm">
                      <span className="h-3 w-3 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
                      <span className="text-brown">{p.name}</span>
                      <span className="ml-auto font-semibold">{rupiahShort(p.value)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="card p-4">
            <h2 className="mb-3 font-display font-bold">Top Menu (Qty)</h2>
            <ul className="space-y-2">
              {topProducts.length === 0 ? (
                <li className="text-sm text-brown/50">Belum ada data</li>
              ) : (
                topProducts.slice(0, 6).map((p, i) => (
                  <li key={i} className="flex items-center gap-3 text-sm">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-cream text-xs font-bold text-accent">
                      {i + 1}
                    </span>
                    <span className="flex-1 truncate">{p.name}</span>
                    <span className="text-brown/60">{p.qty}×</span>
                    <span className="font-semibold">{rupiah(p.total)}</span>
                  </li>
                ))
              )}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="card p-4">
      <p className="text-xs text-brown/60">{label}</p>
      <p className="mt-1 font-display text-lg font-bold leading-tight">{value}</p>
      {sub && <p className="text-[11px] text-accent">{sub}</p>}
    </div>
  );
}
