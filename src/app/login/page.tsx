"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { isSupabaseConfigured } from "@/lib/supabase";

export default function LoginPage() {
  const { signIn } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const configured = isSupabaseConfigured();

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const { error } = await signIn(email.trim(), password);
    setBusy(false);
    if (error) {
      setError("Email atau password salah.");
      return;
    }
    router.replace("/pos");
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-ink px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-3 flex h-20 w-20 items-center justify-center overflow-hidden rounded-2xl bg-white p-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-emblem.png" alt="Kiwari" className="h-full w-full object-contain" />
          </div>
          <h1 className="font-display text-2xl font-bold text-cream">Kiwari POS</h1>
          <p className="mt-1 text-sm text-cream/60">Kopi Kiwari Tikulon · Kasir</p>
        </div>

        <form onSubmit={onSubmit} className="card space-y-4 p-6">
          {!configured && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800">
              Supabase belum dikonfigurasi. Salin <code>.env.local.example</code> menjadi{" "}
              <code>.env.local</code> lalu isi URL & anon key dari dashboard Supabase.
            </div>
          )}
          <div>
            <label className="label" htmlFor="email">
              Email
            </label>
            <input
              id="email"
              type="email"
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="kasir@kiwari.coffee"
              autoComplete="username"
              required
            />
          </div>
          <div>
            <label className="label" htmlFor="password">
              Password
            </label>
            <input
              id="password"
              type="password"
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="current-password"
              required
            />
          </div>
          {error && <p className="text-sm font-medium text-red-600">{error}</p>}
          <button type="submit" disabled={busy} className="btn-primary w-full">
            {busy ? "Masuk…" : "Masuk"}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-cream/40">
          Akun kasir dibuat dari menu Pengaturan (role owner).
        </p>
      </div>
    </div>
  );
}
