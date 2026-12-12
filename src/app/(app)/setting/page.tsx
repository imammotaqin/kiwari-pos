"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { Profile } from "@/lib/types";
import { useAuth } from "@/components/AuthProvider";

export default function SettingPage() {
  const { profile } = useAuth();
  const isOwner = profile?.role === "owner";

  const [staff, setStaff] = useState<Profile[]>([]);
  const [form, setForm] = useState({ full_name: "", email: "", password: "", role: "kasir" as "kasir" | "owner" });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.from("profiles").select("id,email,full_name,role,created_at").order("created_at");
    setStaff((data ?? []) as Profile[]);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function createStaff(e: React.FormEvent) {
    e.preventDefault();
    if (!isOwner) return;
    setBusy(true);
    setMsg(null);

    const email = form.email.trim();
    const password = form.password;
    const fullName = form.full_name.trim();

    if (!fullName || !email || password.length < 6) {
      setMsg({ ok: false, text: "Isi nama, email, dan password minimal 6 karakter." });
      setBusy(false);
      return;
    }

    // 1) daftarkan user
    const { data: authData, error: authErr } = await supabase.auth.signUp({ email, password, options: { data: { full_name: fullName } } });

    if (authErr || !authData.user) {
      setMsg({ ok: false, text: authErr?.message ?? "Gagal membuat akun." });
      setBusy(false);
      return;
    }

    // 2) profile dibuat otomatis lewat trigger (schema.sql). Update role & nama kalau perlu.
    const { error: profileErr } = await supabase
      .from("profiles")
      .upsert({ id: authData.user.id, email, full_name: fullName, role: form.role });

    if (profileErr) {
      setMsg({ ok: false, text: profileErr.message });
    } else {
      setMsg({ ok: true, text: `Akun ${email} dibuat. Kalau belum terverifikasi, cek email konfirmasi.` });
      setForm({ full_name: "", email: "", password: "", role: "kasir" });
      load();
    }
    setBusy(false);
  }

  async function setRole(p: Profile, role: "kasir" | "owner") {
    if (!isOwner) return;
    await supabase.from("profiles").update({ role }).eq("id", p.id);
    load();
  }

  return (
    <div className="mx-auto max-w-4xl p-4 md:p-6">
      <h1 className="mb-5 font-display text-xl font-bold">Pengaturan</h1>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Info toko */}
        <div className="card space-y-3 p-4">
          <h2 className="font-display font-bold">Info Toko</h2>
          <div className="space-y-1 text-sm">
            <p className="text-brown">Nama toko: <b>Kopi Kiwari Tikulon</b></p>
            <p className="text-brown">Struk & identitas toko bisa diubah di <code className="rounded bg-cream px-1">src/lib/print.ts</code> dan <code className="rounded bg-cream px-1">src/lib/thermal.ts</code>.</p>
          </div>
          <div className="rounded-lg bg-cream p-3 text-xs text-brown">
            <p className="font-semibold">Tentang cetak struk</p>
            <ul className="mt-1 list-disc space-y-1 pl-4">
              <li>Printer thermal harus punya mode BLE (Web Bluetooth).</li>
              <li>Buka POS di Chrome/Edge Android untuk cetak Bluetooth.</li>
              <li>Fallback: Cetak via Dialog Sistem (pilih printer yang sudah di-pair).</li>
            </ul>
          </div>
        </div>

        {/* Akun kasir */}
        <div className="space-y-4">
          <div className="card p-4">
            <h2 className="mb-3 font-display font-bold">Akun Kasir</h2>
            <ul className="space-y-2">
              {staff.map((p) => (
                <li key={p.id} className="flex items-center gap-3 rounded-lg bg-cream px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{p.full_name}</p>
                    <p className="truncate text-xs text-brown/60">{p.email}</p>
                  </div>
                  {isOwner ? (
                    <select
                      value={p.role}
                      onChange={(e) => setRole(p, e.target.value as "kasir" | "owner")}
                      className="rounded-md border border-brown/20 bg-white px-2 py-1 text-xs"
                    >
                      <option value="kasir">Kasir</option>
                      <option value="owner">Owner</option>
                    </select>
                  ) : (
                    <span className="text-xs capitalize text-brown/60">{p.role}</span>
                  )}
                </li>
              ))}
            </ul>
          </div>

          {isOwner && (
            <form onSubmit={createStaff} className="card space-y-3 p-4">
              <h2 className="font-display font-bold">Tambah Kasir</h2>
              <div>
                <label className="label">Nama</label>
                <input className="input" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} placeholder="Nama kasir" />
              </div>
              <div>
                <label className="label">Email</label>
                <input className="input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="kasir@kiwari.coffee" />
              </div>
              <div>
                <label className="label">Password (min 6)</label>
                <input className="input" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="••••••" />
              </div>
              <div>
                <label className="label">Role</label>
                <select className="input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as "kasir" | "owner" })}>
                  <option value="kasir">Kasir</option>
                  <option value="owner">Owner</option>
                </select>
              </div>
              {msg && (
                <p className={`text-xs font-medium ${msg.ok ? "text-green-700" : "text-red-600"}`}>{msg.text}</p>
              )}
              <button type="submit" disabled={busy} className="btn-primary w-full">
                {busy ? "Membuat…" : "Buat Akun"}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
