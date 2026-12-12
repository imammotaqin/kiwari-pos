"use client";

import { useAuth } from "@/components/AuthProvider";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function HomePage() {
  const { profile, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (profile) router.replace("/pos");
    else router.replace("/login");
  }, [loading, profile, router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-cream">
      <div className="text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 animate-pulse items-center justify-center rounded-full bg-accent text-xl font-bold text-white">
          K
        </div>
        <p className="text-sm text-brown">Memuat Kiwari POS…</p>
      </div>
    </div>
  );
}
