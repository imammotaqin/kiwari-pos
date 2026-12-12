# Kiwari POS

Point of Sale untuk **Kopi Kiwari Tikulon** — kasir, pembukuan, laporan & cetak struk thermal.

Fitur:
- 🖥️ **Kasir** — grid menu, keranjang, pembayaran tunai/QRIS/debit, hitung kembalian otomatis
- 🔔 **Pesanan Online** — pesanan dari web storefront otomatis masuk sebagai antrian struk, tinggal cetak
- ☕ **Menu** — kelola produk & kategori (role owner)
- 🧾 **Transaksi** — riwayat harian, void, cetak ulang struk
- 📊 **Laporan** — omzet, tren grafik, menu terlaris, metode pembayaran
- 🖨️ **Cetak thermal 58mm** — via Web Bluetooth (Chrome/Edge Android) atau dialog print sistem
- 👥 **Multi-perangkat & multi-kasir** — data sinkron real-time via Supabase

---

## Arsitektur

```
kiwaricoffee.vercel.app (storefront, statis)
        │  checkout → fetch ke Supabase RPC create_web_order (anon)
        ▼
Supabase (Postgres) ────────────► kiwari-pos.vercel.app (POS, Next.js)
        ▲                                  │
        └── create_order (manual kasir) ───┘
```

Dua sumber transaksi masuk ke tabel `orders` yang sama:
- `source = 'pos'` → jualan langsung (kasir), langsung `status = 'paid'`
- `source = 'web'` → pesanan online, masuk `status = 'pending'`, ditandai `paid` setelah dicetak/dibayar

---

## 1. Setup Supabase (database)

1. Buka [supabase.com](https://supabase.com) → buat project baru (region `Singapore` biar dekat).
2. Buka **SQL Editor** → **New query** → tempel seluruh isi `supabase/schema.sql` → **Run**.
   - Ini membuat tabel, fungsi `create_order` & `create_web_order`, RLS, dan **seed menu Kiwari Coffee** (persis seperti `kiwaricoffee.vercel.app`).
3. Buka **Authentication → Users → Add user** untuk membuat akun **owner** pertama (misal email kamu sendiri).
4. Setelah akun owner dibuat, jalankan ini di SQL Editor untuk mengubah role-nya jadi `owner`:
   ```sql
   update public.profiles set role = 'owner' where email = 'email-owner-kamu';
   ```
   (Akun kasir tambahan bisa dibuat dari menu **Pengaturan** di dalam POS.)

5. Catat kredensial untuk langkah berikutnya:
   - **Project Settings → API**: `Project URL` dan `anon public` key.

> Kalau kamu sudah pernah menjalankan schema.sql versi lama (sebelum fitur online),
> jalankan `supabase/migrations/002_web_orders.sql` saja.

---

## 2. Jalankan & deploy POS (Next.js)

### Lokal
```bash
cd kiwari-pos
npm install
```
Salin `.env.local.example` → `.env.local`, isi:
```
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOi...
```
Lalu:
```bash
npm run dev
```
Buka http://localhost:3000

### Deploy ke Vercel
1. Push repo ini ke GitHub, lalu import ke [vercel.com](https://vercel.com).
2. Root directory = `kiwari-pos`.
3. Di **Environment Variables**, tambah `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY` (nilai sama seperti `.env.local`).
4. Deploy. Selesai — POS bisa diakses dari HP/laptop mana pun.

---

## 3. Hubungkan storefront (kiwari-coffee)

Di repo `kiwari-coffee`, buka `app.js` lalu isi dua konstanta paling atas:

```js
const POS_SUPABASE_URL = 'https://xxxx.supabase.co';
const POS_SUPABASE_ANON_KEY = 'eyJhbGciOi...'; // anon public key, bukan service_role
```

Deploy ulang storefront ke Vercel. Sekarang setiap pesanan pelanggan:
1. Tetap terkirim ke WhatsApp (perilaku lama, tidak berubah).
2. **Plus** otomatis masuk ke POS di menu **Online** sebagai `pending`.

> Keamanan: anon key memang publik. Pesanan online masuk sebagai `pending` dan **tidak dihitung
> ke laporan** sampai dikonfirmasi (ditandai selesai) dari POS, jadi spam order hanya jadi antrian
> yang bisa dibatalkan.

---

## 4. Printer thermal (58 mm Bluetooth)

POS mendukung 2 cara cetak:

| Cara | Kapan dipakai |
|---|---|
| **Cetak Bluetooth** (Web Bluetooth) | Chrome/Edge di **HP Android**. Printer thermal harus **BLE-enabled**. |
| **Cetak via Dialog Sistem** | Fallback. Buka struk di jendela baru → auto print → pilih printer yang sudah di-pair di pengaturan Bluetooth HP. |

Cara pakai:
1. Nyalakan printer thermal 58mm.
2. Pastikan printer **tidak sedang ter-pair** ke HP lain.
3. Di POS → buka pesanan → **Cetak Struk (Bluetooth)** → pilih printer dari popup → struk keluar.

> Catatan: Web Bluetooth hanya menjangkau printer **BLE**. Kebanyakan printer thermal portable
> 58mm modern sudah BLE. Kalau printer kamu classic-Bluetooth (SPP) saja, gunakan **Cetak via
> Dialog Sistem** (struk dibuka sebagai halaman, print ke printer yang terpasang lewat pengaturan
> Android, atau simpan gambar lalu cetak dari aplikasi bawaan printer).

---

## 5. Alur kerja sehari-hari

**Jualan langsung (kasir):**
1. Buka POS → **Kasir** → tap menu → atur qty & catatan → **Bayar** → pilih metode → selesai → cetak struk.

**Pesanan online (dari web):**
1. Buka **Online** → lihat badge jumlah pesanan baru.
2. Tap pesanan → **Cetak Struk (Bluetooth)**.
3. Setelah siap/dibayar → pilih metode bayar (Tunai/QRIS/Debit) untuk **tandai selesai**.
4. Order yang sudah selesai otomatis masuk ke **Laporan** & **Transaksi**.

**Pesanan chat langsung / ke rumah (manual):**
1. Buka **Kasir** → masukkan pesanan manual persis seperti jualan langsung.

---

## Struktur folder (kiwari-pos)

```
kiwari-pos/
├── supabase/
│   ├── schema.sql                 # skema lengkap + seed menu + RPC + RLS
│   └── migrations/002_web_orders.sql
├── src/
│   ├── app/
│   │   ├── (app)/                 # halaman yang butuh login
│   │   │   ├── pos/               # kasir
│   │   │   ├── online/            # antrian pesanan web
│   │   │   ├── produk/            # kelola menu
│   │   │   ├── transaksi/         # riwayat
│   │   │   ├── report/            # laporan & grafik
│   │   │   └── setting/           # akun kasir
│   │   ├── login/
│   │   └── globals.css
│   ├── components/
│   │   ├── AuthProvider.tsx
│   │   ├── Sidebar.tsx
│   │   └── pos/                   # PaymentModal, ReceiptModal
│   └── lib/
│       ├── supabase.ts
│       ├── thermal.ts             # encoder ESC/POS + Web Bluetooth
│       ├── print.ts               # cetak via dialog sistem
│       ├── format.ts
│       └── types.ts
└── ...
```

## Nama & identitas struk

Nama toko di struk di-hardcode di `src/lib/thermal.ts` dan `src/lib/print.ts` ("KOPI KIWARI TIKULON").
Kalau mau ganti, cari string itu di kedua file.
