"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "./AuthProvider";
import { supabase } from "@/lib/supabase";

const NAV = [
  { href: "/pos", label: "Kasir", icon: "🖥️" },
  { href: "/online", label: "Online", icon: "🔔", badge: true },
  { href: "/produk", label: "Menu", icon: "☕" },
  { href: "/transaksi", label: "Transaksi", icon: "🧾" },
  { href: "/report", label: "Laporan", icon: "📊" },
  { href: "/setting", label: "Pengaturan", icon: "⚙️" },
];

export function Sidebar() {
  const pathname = usePathname();
  const { profile, signOut } = useAuth();
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    async function fetchCount() {
      const { count } = await supabase
        .from("orders")
        .select("id", { count: "exact", head: true })
        .eq("source", "web")
        .eq("status", "pending");
      setPendingCount(count ?? 0);
    }
    fetchCount();
    const t = setInterval(fetchCount, 30000);
    return () => clearInterval(t);
  }, []);

  const isActive = (href: string) => pathname === href || pathname.startsWith(href + "/");

  return (
    <aside className="fixed inset-y-0 left-0 z-30 flex w-16 flex-col border-r border-brown/10 bg-ink text-cream md:w-60">
      <div className="flex h-16 items-center gap-3 border-b border-white/10 px-3 md:px-4">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-emblem.png" alt="Kiwari" className="h-full w-full object-contain" />
        </div>
        <div className="hidden md:block">
          <p className="font-display text-sm font-semibold leading-tight">Kiwari POS</p>
          <p className="text-[11px] text-cream/60">Kopi Kiwari Tikulon</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 px-2 py-4">
        {NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`flex items-center gap-3 rounded-lg px-2 py-2.5 text-sm transition ${
              isActive(item.href)
                ? "bg-accent text-white"
                : "text-cream/80 hover:bg-white/10 hover:text-white"
            }`}
            title={item.label}
          >
            <span className="relative text-base">
              {item.icon}
              {item.badge && pendingCount > 0 && (
                <span className="absolute -right-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                  {pendingCount > 9 ? "9+" : pendingCount}
                </span>
              )}
            </span>
            <span className="hidden md:inline">{item.label}</span>
            {item.badge && pendingCount > 0 && (
              <span className="ml-auto hidden rounded-full bg-red-500 px-2 text-[10px] font-bold text-white md:inline">
                {pendingCount}
              </span>
            )}
          </Link>
        ))}
      </nav>

      <div className="border-t border-white/10 p-2">
        <div className="hidden px-2 pb-2 md:block">
          <p className="truncate text-xs font-medium text-cream">{profile?.full_name}</p>
          <p className="text-[11px] capitalize text-cream/50">{profile?.role}</p>
        </div>
        <button
          onClick={signOut}
          className="flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-sm text-cream/80 hover:bg-white/10 hover:text-white"
          title="Keluar"
        >
          <span className="text-base">🚪</span>
          <span className="hidden md:inline">Keluar</span>
        </button>
      </div>
    </aside>
  );
}
