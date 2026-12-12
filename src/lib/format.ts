export function rupiah(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.round(value || 0));
}

export function rupiahShort(value: number): string {
  const v = Math.round(value || 0);
  if (v >= 1_000_000) return "Rp" + (v / 1_000_000).toFixed(v % 1_000_000 === 0 ? 0 : 1) + "jt";
  if (v >= 1_000) return "Rp" + Math.round(v / 1_000) + "rb";
  return "Rp" + v;
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDateShort(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
  });
}

const JAKARTA = "Asia/Jakarta";

/** Ambil y/m/d sebuah tanggal dalam zona Jakarta. */
export function jakartaParts(iso: string | Date): { y: number; m: number; d: number } {
  const dt = typeof iso === "string" ? new Date(iso) : iso;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: JAKARTA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(dt);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return { y: Number(get("year")), m: Number(get("month")), d: Number(get("day")) };
}

/** Kunci tanggal Jakarta YYYY-MM-DD (untuk bucketing laporan). */
export function jakartaDateKey(iso: string | Date): string {
  const { y, m, d } = jakartaParts(iso);
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Tanggal lokal Jakarta dalam format YYYY-MM-DD (untuk filter laporan). */
export function todayJakarta(): string {
  return jakartaDateKey(new Date());
}

/**
 * Daftar kunci tanggal Jakarta untuk N hari terakhir (termasuk hari ini).
 * Menggunakan aritmetika UTC murni sebagai kalender agar tidak terpengaruh DST.
 */
export function lastDayKeys(n: number): string[] {
  const { y, m, d } = jakartaParts(new Date());
  const base = Date.UTC(y, m - 1, d);
  const keys: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const dt = new Date(base);
    dt.setUTCDate(dt.getUTCDate() - i);
    const k = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(
      dt.getUTCDate()
    ).padStart(2, "0")}`;
    keys.push(k);
  }
  return keys;
}

/** Label pendek "12 Des" dari kunci YYYY-MM-DD. */
export function keyToLabel(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.toLocaleDateString("id-ID", { day: "numeric", month: "short" });
}

/** Kunci tanggal Jakarta dari tanggal 1 bulan berjalan sampai hari ini. */
export function monthKeys(): string[] {
  const { y, m, d } = jakartaParts(new Date());
  const keys: string[] = [];
  for (let day = 1; day <= d; day++) {
    keys.push(`${y}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
  }
  return keys;
}

/** Buat kode struk unik: KW-YYMMDD-XXXX. */
export function makeOrderCode(ts: Date = new Date()): string {
  const stamp =
    String(ts.getFullYear()).slice(2) +
    String(ts.getMonth() + 1).padStart(2, "0") +
    String(ts.getDate()).padStart(2, "0");
  const tail = ts.getTime().toString(36).slice(-4).toUpperCase();
  return `KW-${stamp}-${tail}`;
}
