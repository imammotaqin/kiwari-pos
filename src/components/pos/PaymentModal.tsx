"use client";

import { useEffect, useMemo, useState } from "react";
import { rupiah } from "@/lib/format";
import type { PaymentMethod } from "@/lib/types";
import { PAYMENT_LABEL } from "@/lib/types";

interface Props {
  total: number;
  onConfirm: (method: PaymentMethod, paid: number) => void;
  onCancel: () => void;
  busy?: boolean;
}

const METHODS: { id: PaymentMethod; icon: string }[] = [
  { id: "cash", icon: "💵" },
  { id: "qris", icon: "📱" },
  { id: "debit", icon: "💳" },
];

const QUICK = [20000, 50000, 100000];

export function PaymentModal({ total, onConfirm, onCancel, busy }: Props) {
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [paidStr, setPaidStr] = useState("");

  useEffect(() => {
    if (method === "cash") setPaidStr(String(total));
    else setPaidStr("");
  }, [method, total]);

  const paid = useMemo(() => {
    const n = Number(paidStr.replace(/[^\d]/g, ""));
    return Number.isFinite(n) ? n : 0;
  }, [paidStr]);

  const change = Math.max(0, paid - total);
  const isCash = method === "cash";
  const enough = !isCash || paid >= total;

  function submit() {
    if (!enough) return;
    onConfirm(method, isCash ? paid : total);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4">
      <div className="w-full max-w-md rounded-t-2xl bg-white p-5 sm:rounded-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-lg font-bold">Pembayaran</h2>
          <button onClick={onCancel} className="text-brown/60 hover:text-ink" aria-label="Tutup">
            ✕
          </button>
        </div>

        <div className="mb-4 rounded-xl bg-ink p-4 text-center text-cream">
          <p className="text-xs text-cream/60">Total Bayar</p>
          <p className="font-display text-3xl font-bold">{rupiah(total)}</p>
        </div>

        <p className="label">Metode</p>
        <div className="mb-4 grid grid-cols-3 gap-2">
          {METHODS.map((m) => (
            <button
              key={m.id}
              onClick={() => setMethod(m.id)}
              className={`flex flex-col items-center gap-1 rounded-lg border px-2 py-3 text-sm font-semibold transition ${
                method === m.id
                  ? "border-accent bg-accent/10 text-accent"
                  : "border-brown/15 text-brown hover:border-accent/40"
              }`}
            >
              <span className="text-xl">{m.icon}</span>
              {PAYMENT_LABEL[m.id]}
            </button>
          ))}
        </div>

        {isCash && (
          <div className="mb-4">
            <label className="label" htmlFor="paid">
              Uang Diterima
            </label>
            <input
              id="paid"
              inputMode="numeric"
              className="input text-lg font-semibold"
              value={paidStr}
              onChange={(e) => setPaidStr(e.target.value)}
              placeholder="0"
            />
            <div className="mt-2 flex flex-wrap gap-2">
              {QUICK.map((q) => (
                <button
                  key={q}
                  onClick={() => setPaidStr(String(q))}
                  className="rounded-md border border-brown/20 px-3 py-1 text-xs font-semibold text-brown hover:bg-brown/5"
                >
                  {rupiah(q)}
                </button>
              ))}
              <button
                onClick={() => setPaidStr(String(total))}
                className="rounded-md border border-accent/40 px-3 py-1 text-xs font-semibold text-accent hover:bg-accent/5"
              >
                Uang Pas
              </button>
            </div>
            <div className="mt-3 flex items-center justify-between rounded-lg bg-cream px-3 py-2">
              <span className="text-xs text-brown">Kembalian</span>
              <span className={`text-sm font-bold ${change > 0 ? "text-green-700" : "text-brown"}`}>
                {rupiah(change)}
              </span>
            </div>
          </div>
        )}

        {!isCash && (
          <div className="mb-4 rounded-lg bg-cream px-3 py-2 text-center text-sm text-brown">
            {PAYMENT_LABEL[method]} · pembayaran penuh {rupiah(total)}
          </div>
        )}

        <div className="flex gap-2">
          <button onClick={onCancel} className="btn-ghost flex-1">
            Batal
          </button>
          <button onClick={submit} disabled={!enough || busy} className="btn-primary flex-1">
            {busy ? "Menyimpan…" : isCash ? "Selesaikan" : "Bayar"}
          </button>
        </div>
      </div>
    </div>
  );
}
