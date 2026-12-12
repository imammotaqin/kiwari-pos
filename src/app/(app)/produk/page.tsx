"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { Category, Product } from "@/lib/types";
import { rupiah } from "@/lib/format";
import { useAuth } from "@/components/AuthProvider";

export default function ProdukPage() {
  const { profile } = useAuth();
  const isOwner = profile?.role === "owner";

  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  // form state
  const [form, setForm] = useState({ id: "", name: "", price: "", category_id: "none", active: true });
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // kategori baru
  const [newCat, setNewCat] = useState("");
  const [addingCat, setAddingCat] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [c, p] = await Promise.all([
      supabase.from("categories").select("id,name,sort").order("sort"),
      supabase.from("products").select("id,name,price,category_id,active,sort").order("sort"),
    ]);
    if (c.data) setCategories(c.data);
    if (p.data) setProducts(p.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function resetForm() {
    setForm({ id: "", name: "", price: "", category_id: "none", active: true });
    setEditing(false);
    setError("");
  }

  function startEdit(p: Product) {
    setForm({
      id: p.id,
      name: p.name,
      price: String(p.price),
      category_id: p.category_id ?? "none",
      active: p.active,
    });
    setEditing(true);
    setError("");
  }

  async function saveProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!isOwner) return;
    setSaving(true);
    setError("");

    const price = Number(form.price.replace(/[^\d]/g, ""));
    if (!form.name.trim() || !Number.isFinite(price) || price <= 0) {
      setError("Nama dan harga wajib diisi (harga > 0).");
      setSaving(false);
      return;
    }

    const payload = {
      name: form.name.trim(),
      price,
      category_id: form.category_id === "none" ? null : form.category_id,
      active: form.active,
    };

    if (editing) {
      const { error } = await supabase.from("products").update(payload).eq("id", form.id);
      if (error) setError(error.message);
    } else {
      const { error } = await supabase.from("products").insert({ ...payload, sort: products.length });
      if (error) setError(error.message);
    }

    setSaving(false);
    if (!error) {
      resetForm();
      load();
    }
  }

  async function toggleActive(p: Product) {
    if (!isOwner) return;
    await supabase.from("products").update({ active: !p.active }).eq("id", p.id);
    load();
  }

  async function deleteProduct(p: Product) {
    if (!isOwner) return;
    if (!confirm(`Hapus menu "${p.name}"?`)) return;
    await supabase.from("products").delete().eq("id", p.id);
    load();
  }

  async function addCategory() {
    if (!isOwner || !newCat.trim()) return;
    setAddingCat(true);
    await supabase.from("categories").insert({ name: newCat.trim(), sort: categories.length });
    setNewCat("");
    setAddingCat(false);
    load();
  }

  async function deleteCategory(c: Category) {
    if (!isOwner) return;
    if (!confirm(`Hapus kategori "${c.name}"? Menu di dalamnya tetap ada.`)) return;
    await supabase.from("categories").delete().eq("id", c.id);
    load();
  }

  const catName = (id: string | null) => categories.find((c) => c.id === id)?.name ?? "—";

  return (
    <div className="mx-auto max-w-5xl p-4 md:p-6">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h1 className="font-display text-xl font-bold">Menu / Produk</h1>
          <p className="text-sm text-brown/60">{products.length} menu · {categories.length} kategori</p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Daftar produk */}
        <div className="lg:col-span-2">
          <div className="card divide-y divide-brown/5">
            {loading ? (
              <div className="p-6 text-center text-brown/50">Memuat…</div>
            ) : products.length === 0 ? (
              <div className="p-6 text-center text-brown/50">Belum ada menu.</div>
            ) : (
              products.map((p) => (
                <div key={p.id} className="flex items-center gap-3 p-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-cream text-lg">
                    ☕
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className={`truncate text-sm font-semibold ${p.active ? "" : "text-brown/40 line-through"}`}>
                      {p.name}
                    </p>
                    <p className="text-xs text-brown/60">
                      {catName(p.category_id)} · {rupiah(p.price)}
                    </p>
                  </div>
                  {isOwner && (
                    <div className="flex shrink-0 gap-1">
                      <IconBtn onClick={() => startEdit(p)} title="Edit">✏️</IconBtn>
                      <IconBtn onClick={() => toggleActive(p)} title={p.active ? "Nonaktifkan" : "Aktifkan"}>
                        {p.active ? "👁️" : "🚫"}
                      </IconBtn>
                      <IconBtn onClick={() => deleteProduct(p)} title="Hapus">🗑️</IconBtn>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Form + kategori */}
        <div className="space-y-4">
          {isOwner && (
            <form onSubmit={saveProduct} className="card space-y-3 p-4">
              <h2 className="font-display font-bold">{editing ? "Edit Menu" : "Tambah Menu"}</h2>
              <div>
                <label className="label">Nama</label>
                <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Kiwarabica" />
              </div>
              <div>
                <label className="label">Harga (Rp)</label>
                <input className="input" inputMode="numeric" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} placeholder="17000" />
              </div>
              <div>
                <label className="label">Kategori</label>
                <select className="input" value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}>
                  <option value="none">Tanpa kategori</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 text-sm text-brown">
                <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
                Aktif (tampil di kasir)
              </label>
              {error && <p className="text-xs font-medium text-red-600">{error}</p>}
              <div className="flex gap-2">
                <button type="submit" disabled={saving} className="btn-primary flex-1">
                  {saving ? "Menyimpan…" : editing ? "Simpan" : "Tambah"}
                </button>
                {editing && (
                  <button type="button" onClick={resetForm} className="btn-ghost">Batal</button>
                )}
              </div>
            </form>
          )}

          <div className="card p-4">
            <h2 className="mb-3 font-display font-bold">Kategori</h2>
            <ul className="space-y-1">
              {categories.map((c) => (
                <li key={c.id} className="flex items-center justify-between rounded-md bg-cream px-3 py-2 text-sm">
                  <span>{c.name}</span>
                  {isOwner && (
                    <button onClick={() => deleteCategory(c)} className="text-xs text-red-600 hover:underline">Hapus</button>
                  )}
                </li>
              ))}
            </ul>
            {isOwner && (
              <div className="mt-3 flex gap-2">
                <input className="input" value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="Kategori baru" />
                <button onClick={addCategory} disabled={addingCat} className="btn-primary shrink-0">
                  {addingCat ? "…" : "Tambah"}
                </button>
              </div>
            )}
          </div>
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
