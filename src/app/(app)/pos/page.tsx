"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { Category, Order, OrderItemInput, PaymentMethod, Product } from "@/lib/types";
import { rupiah, makeOrderCode } from "@/lib/format";
import { useAuth } from "@/components/AuthProvider";
import { PaymentModal } from "@/components/pos/PaymentModal";
import { ReceiptModal } from "@/components/pos/ReceiptModal";

interface CartItem extends OrderItemInput {
  subtotal: number;
}

export default function PosPage() {
  const { profile } = useAuth();
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [activeCat, setActiveCat] = useState<string>("all");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showPay, setShowPay] = useState(false);
  const [saving, setSaving] = useState(false);
  const [doneOrder, setDoneOrder] = useState<Order | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const [catRes, prodRes] = await Promise.all([
      supabase.from("categories").select("id,name,sort").order("sort"),
      supabase.from("products").select("id,name,price,category_id,active,sort").eq("active", true).order("sort"),
    ]);
    if (catRes.data) setCategories(catRes.data);
    if (prodRes.data) setProducts(prodRes.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(
    () => (activeCat === "all" ? products : products.filter((p) => p.category_id === activeCat)),
    [products, activeCat]
  );

  const total = useMemo(() => cart.reduce((s, i) => s + i.subtotal, 0), [cart]);
  const totalQty = useMemo(() => cart.reduce((s, i) => s + i.qty, 0), [cart]);

  function addToCart(product: Product) {
    setCart((prev) => {
      const found = prev.find((i) => i.product_id === product.id);
      if (found) {
        return prev.map((i) =>
          i.product_id === product.id ? { ...i, qty: i.qty + 1, subtotal: (i.qty + 1) * i.price } : i
        );
      }
      return [...prev, { product_id: product.id, name: product.name, price: product.price, qty: 1, subtotal: product.price }];
    });
  }

  function setQty(productId: string, qty: number) {
    setCart((prev) =>
      prev
        .map((i) => (i.product_id === productId ? { ...i, qty, subtotal: qty * i.price } : i))
        .filter((i) => i.qty > 0)
    );
  }

  function setNote(productId: string, note: string) {
    setCart((prev) => prev.map((i) => (i.product_id === productId ? { ...i, note } : i)));
  }

  function clearCart() {
    setCart([]);
  }

  async function confirmPayment(method: PaymentMethod, paid: number) {
    if (!profile) return;
    setSaving(true);
    setError("");
    const change = Math.max(0, paid - total);

    const orderPayload = {
      p_code: makeOrderCode(),
      p_total: total,
      p_paid: method === "cash" ? paid : total,
      p_change: method === "cash" ? change : 0,
      p_payment_method: method,
      p_cashier_id: profile.id,
      p_cashier_name: profile.full_name || profile.email,
      p_items: cart.map((i) => ({
        product_id: i.product_id,
        name: i.name,
        price: i.price,
        qty: i.qty,
        subtotal: i.subtotal,
        note: i.note || "",
      })),
    };

    const { data: orderId, error: rpcError } = await supabase.rpc("create_order", orderPayload);
    setSaving(false);

    if (rpcError) {
      setError(rpcError.message);
      return;
    }

    const created: Order = {
      id: orderId as string,
      code: orderPayload.p_code,
      total,
      paid: method === "cash" ? paid : total,
      change: method === "cash" ? change : 0,
      payment_method: method,
      cashier_id: profile.id,
      cashier_name: profile.full_name || profile.email,
      status: "paid",
      source: "pos",
      created_at: new Date().toISOString(),
      items: cart.map((i) => ({ ...i, id: "", order_id: orderId as string })),
    };

    setShowPay(false);
    clearCart();
    setDoneOrder(created);
  }

  return (
    <div className="flex h-screen flex-col">
      {/* Header */}
      <header className="flex h-14 items-center justify-between border-b border-brown/10 bg-white px-4">
        <div>
          <h1 className="font-display text-lg font-bold leading-none">Kasir</h1>
          <p className="text-[11px] text-brown/60">
            {new Date().toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-cream px-3 py-1 text-xs font-semibold text-brown">{profile?.full_name}</span>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Produk */}
        <section className="flex flex-1 flex-col overflow-hidden">
          <div className="flex gap-2 overflow-x-auto border-b border-brown/10 bg-white px-3 py-2">
            <CatTab active={activeCat === "all"} onClick={() => setActiveCat("all")}>
              Semua
            </CatTab>
            {categories.map((c) => (
              <CatTab key={c.id} active={activeCat === c.id} onClick={() => setActiveCat(c.id)}>
                {c.name}
              </CatTab>
            ))}
          </div>

          {loading ? (
            <div className="flex flex-1 items-center justify-center text-brown/50">Memuat menu…</div>
          ) : (
            <div className="grid flex-1 auto-rows-min grid-cols-2 gap-3 overflow-y-auto p-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {filtered.map((p) => (
                <button
                  key={p.id}
                  onClick={() => addToCart(p)}
                  className="card flex flex-col items-center gap-1 p-3 text-center transition hover:border-accent hover:shadow-md active:scale-[0.98]"
                >
                  <span className="text-2xl">☕</span>
                  <span className="line-clamp-2 text-sm font-semibold leading-tight">{p.name}</span>
                  <span className="text-xs font-bold text-accent">{rupiah(p.price)}</span>
                </button>
              ))}
              {filtered.length === 0 && (
                <div className="col-span-full py-16 text-center text-sm text-brown/50">Belum ada menu di kategori ini.</div>
              )}
            </div>
          )}
        </section>

        {/* Keranjang */}
        <aside className="hidden w-80 shrink-0 flex-col border-l border-brown/10 bg-white md:flex">
          <CartPanel cart={cart} total={total} totalQty={totalQty} onSetQty={setQty} onSetNote={setNote} onClear={clearCart} onPay={() => setShowPay(true)} />
        </aside>
      </div>

      {/* Bar bawah mobile */}
      <div className="flex items-center justify-between gap-3 border-t border-brown/10 bg-white p-3 md:hidden">
        <div>
          <p className="text-xs text-brown/60">{totalQty} item</p>
          <p className="font-display text-lg font-bold leading-none">{rupiah(total)}</p>
        </div>
        <button onClick={() => setShowPay(true)} disabled={cart.length === 0} className="btn-primary">
          Bayar
        </button>
      </div>

      {error && (
        <div className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-red-600 px-4 py-2 text-sm text-white shadow-lg">
          {error}
        </div>
      )}

      {showPay && (
        <PaymentModal total={total} onCancel={() => setShowPay(false)} onConfirm={confirmPayment} busy={saving} />
      )}

      {doneOrder && <ReceiptModal order={doneOrder} onClose={() => setDoneOrder(null)} />}
    </div>
  );
}

function CatTab({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold transition ${
        active ? "bg-accent text-white" : "bg-cream text-brown hover:bg-brown/10"
      }`}
    >
      {children}
    </button>
  );
}

function CartPanel({
  cart,
  total,
  totalQty,
  onSetQty,
  onSetNote,
  onClear,
  onPay,
}: {
  cart: CartItem[];
  total: number;
  totalQty: number;
  onSetQty: (id: string, qty: number) => void;
  onSetNote: (id: string, note: string) => void;
  onClear: () => void;
  onPay: () => void;
}) {
  return (
    <>
      <div className="flex items-center justify-between border-b border-brown/10 px-4 py-3">
        <h2 className="font-display font-bold">
          Pesanan <span className="text-brown/50">({totalQty})</span>
        </h2>
        {cart.length > 0 && (
          <button onClick={onClear} className="text-xs font-semibold text-red-600 hover:underline">
            Kosongkan
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-3">
        {cart.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-brown/40">
            <span className="text-4xl">🛒</span>
            <p className="text-sm">Belum ada pesanan.</p>
            <p className="text-xs">Tap menu untuk menambahkan.</p>
          </div>
        ) : (
          <ul className="space-y-3">
            {cart.map((item) => (
              <li key={item.product_id} className="rounded-lg border border-brown/10 p-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold leading-tight">{item.name}</p>
                  <span className="shrink-0 text-sm font-bold text-accent">{rupiah(item.subtotal)}</span>
                </div>
                <input
                  value={item.note || ""}
                  onChange={(e) => onSetNote(item.product_id, e.target.value)}
                  placeholder="Catatan (opsional)"
                  className="mt-2 w-full rounded-md border border-brown/10 px-2 py-1 text-xs outline-none focus:border-accent"
                />
                <div className="mt-2 flex items-center justify-between">
                  <div className="flex items-center gap-1">
                    <QtyBtn onClick={() => onSetQty(item.product_id, item.qty - 1)}>−</QtyBtn>
                    <span className="w-8 text-center text-sm font-bold">{item.qty}</span>
                    <QtyBtn onClick={() => onSetQty(item.product_id, item.qty + 1)}>+</QtyBtn>
                  </div>
                  <span className="text-xs text-brown/60">@ {rupiah(item.price)}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="border-t border-brown/10 p-4">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-sm text-brown">Total</span>
          <span className="font-display text-2xl font-bold">{rupiah(total)}</span>
        </div>
        <button onClick={onPay} disabled={cart.length === 0} className="btn-primary w-full py-3 text-base">
          Bayar Sekarang
        </button>
      </div>
    </>
  );
}

function QtyBtn({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className="flex h-7 w-7 items-center justify-center rounded-md border border-brown/20 text-base font-bold text-brown hover:bg-brown/5"
    >
      {children}
    </button>
  );
}
