import type { Order, OrderItem } from "./types";
import { PAYMENT_LABEL } from "./types";

/**
 * Encoder struk thermal ESC/POS (58mm) + cetak via Web Bluetooth.
 *
 * Catatan penting:
 *  - Web Bluetooth HANYA mendukung printer thermal yang punya mode BLE
 *    (kebanyakan printer portable 58mm modern sudah BLE).
 *  - Printer classic-Bluetooth (SPP) tidak bisa dijangkau langsung Web Bluetooth.
 *    Untuk itu, fallback: cetak via dialog print Android ke printer yang sudah
 *    di-pair, atau simpan struk sebagai gambar.
 */

const ESC = 0x1b;
const GS = 0x1d;

/** Muat emblem logo, ubah ke raster 1-bit hitam/putih untuk dicetak. */
async function loadLogoRaster(maxWidth = 192): Promise<{ width: number; height: number; bytes: Uint8Array } | null> {
  try {
    const img = new Image();
    img.src = "/logo.jpeg";
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("logo gagal dimuat"));
    });

    const size = maxWidth;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, 0, 0, size, size);

    const imageData = ctx.getImageData(0, 0, size, size);
    const px = imageData.data;

    // Deteksi apakah logo dominan gelap (untuk invert, biar cocok di kertas putih)
    let dark = 0;
    for (let i = 0; i < px.length; i += 4) {
      const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      if (lum < 128) dark++;
    }
    const invert = dark > (px.length / 4) * 0.5;

    const bytesPerRow = Math.ceil(size / 8);
    const bytes = new Uint8Array(bytesPerRow * size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = (y * size + x) * 4;
        const lum = 0.299 * px[idx] + 0.587 * px[idx + 1] + 0.114 * px[idx + 2];
        let black = lum < 150;
        if (invert) black = !black;
        if (black) bytes[y * bytesPerRow + (x >> 3)] |= 0x80 >> (x & 7);
      }
    }
    return { width: size, height: size, bytes };
  } catch {
    return null;
  }
}

/** Struk jadi array byte ESC/POS (termasuk logo). */
export async function encodeReceipt(order: Order): Promise<Uint8Array> {
  const logo = await loadLogoRaster(320);
  const encoder = new TextEncoder();
  const out: number[] = [];

  const text = (s: string) => {
    out.push(...encoder.encode(s));
  };
  const line = (s: string) => {
    text(s);
    out.push(0x0a);
  };
  const init = () => {
    out.push(ESC, 0x40); // reset
  };
  const center = () => {
    out.push(ESC, 0x61, 0x01); // align center
  };
  const left = () => {
    out.push(ESC, 0x61, 0x00); // align left
  };
  const bold = (on: boolean) => {
    out.push(ESC, 0x45, on ? 1 : 0);
  };
  const cut = () => {
    out.push(GS, 0x56, 0x42, 0x00); // partial cut
  };
  const feed = (n: number) => {
    for (let i = 0; i < n; i++) out.push(0x0a);
  };

  const W = 32; // 58mm / font A ≈ 32 char
  const pad = (s: string, width: number) => {
    const visible = [...s].length;
    if (visible >= width) return s.slice(0, width);
    return s + " ".repeat(width - visible);
  };
  const pair = (l: string, r: string) => {
    const avail = W - r.length;
    const lv = [...l].length <= avail ? l : [...l].slice(0, avail).join("");
    return lv + " ".repeat(Math.max(0, W - [...lv].length - [...r].length)) + r;
  };

  const money = (v: number) => "Rp" + new Intl.NumberFormat("id-ID").format(Math.round(v || 0));

  const wrap = (value: string, width: number): string[] => {
    const words = String(value == null ? "" : value).split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let cur = "";
    words.forEach((word) => {
      const test = cur ? cur + " " + word : word;
      if ([...test].length <= width || !cur) cur = test;
      else {
        lines.push(cur);
        cur = word;
      }
    });
    if (cur) lines.push(cur);
    return lines.length ? lines : [""];
  };

  init();

  // Logo
  if (logo) {
    center();
    const bytesPerRow = Math.ceil(logo.width / 8);
    const xL = bytesPerRow & 0xff;
    const xH = (bytesPerRow >> 8) & 0xff;
    const yL = logo.height & 0xff;
    const yH = (logo.height >> 8) & 0xff;
    out.push(GS, 0x76, 0x30, 0x00, xL, xH, yL, yH); // GS v 0 — print raster bit image
    for (let i = 0; i < logo.bytes.length; i++) out.push(logo.bytes[i]);
    feed(1);
  }

  // Kop
  center();
  bold(true);
  line("KOPI KIWARI TIKULON");
  bold(false);
  line("Greenland Forest Hill Bogor");
  line("=".repeat(W));
  left();

  // Info transaksi
  const d = new Date(order.created_at);
  const ts = d.toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  line(pad(ts, 22) + " " + order.code);
  line("Kasir : " + order.cashier_name);
  line("-".repeat(W));

  // Item
  order.items.forEach((item: OrderItem) => {
    bold(true);
    line(item.name);
    bold(false);
    if (item.note) line("  * " + item.note);
    line(pair("  " + item.qty + " x " + money(item.price), money(item.subtotal)));
  });

  line("-".repeat(W));

  // Total
  bold(true);
  line(pair("TOTAL", money(order.total)));
  bold(false);

  if (order.source === "web") {
    const payLabel = order.customer_payment === "QRIS" ? "QRIS" : "Tunai";
    line(pair("Metode", payLabel));
    line("-".repeat(W));
    bold(true);
    line("PENERIMA");
    bold(false);
    if (order.customer_name) line("Nama  : " + order.customer_name);
    if (order.customer_phone) line("WA    : " + order.customer_phone);
    if (order.customer_address) {
      wrap("Alamat: " + order.customer_address, W).forEach((l) => line(l));
    }
    if (order.customer_note) {
      wrap("Catat : " + order.customer_note, W).forEach((l) => line(l));
    }
  } else {
    line(pair("Bayar", money(order.paid)));
    line(pair("Kembali", money(order.change)));
    line(pair("Metode", PAYMENT_LABEL[order.payment_method]));
  }
  feed(1);

  center();
  line("Terima kasih sudah ngopi!");
  line("Simpan struk ini sebagai bukti.");
  feed(3);
  cut();

  return new Uint8Array(out);
}

/** UUID umum printer thermal BLE. */
const THERMAL_SERVICES = [
  "0000ff00-0000-1000-8000-00805f9b34fb",
  "0000ffe0-0000-1000-8000-00805f9b34fb",
  "000018f0-0000-1000-8000-00805f9b34fb",
  "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
];

const WRITE_CHARS = [
  "0000ff02-0000-1000-8000-00805f9b34fb",
  "0000ff02-0000-1000-8000-00805f9b34fb",
];

export interface BlePrintResult {
  ok: boolean;
  error?: string;
}

function isWebBluetoothAvailable(): boolean {
  return typeof navigator !== "undefined" && "bluetooth" in navigator;
}

/**
 * Cetak bytes ke printer thermal via Web Bluetooth (BLE).
 * Hanya berjalan di Android Chrome/Edge. Harus dipanggil dari gesture user.
 */
export async function printViaBluetooth(bytesToPrint: Uint8Array): Promise<BlePrintResult> {
  if (!isWebBluetoothAvailable()) {
    return { ok: false, error: "Web Bluetooth tidak didukung browser ini. Gunakan Chrome/Edge di HP Android." };
  }

  const nav = navigator as unknown as {
    bluetooth: {
      requestDevice: (opts: unknown) => Promise<BluetoothDevice>;
    };
  };

  let device: BluetoothDevice | null = null;
  try {
    device = await nav.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: THERMAL_SERVICES,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/cancel|chooser|user/i.test(msg)) return { ok: false, error: "Pemilihan printer dibatalkan." };
    return { ok: false, error: "Gagal memilih printer: " + msg };
  }

  if (!device) return { ok: false, error: "Tidak ada printer dipilih." };

  try {
    const server = await device.gatt!.connect();

    let service: BluetoothRemoteGATTService | null = null;
    for (const uuid of THERMAL_SERVICES) {
      try {
        service = await server.getPrimaryService(uuid);
        if (service) break;
      } catch {
        /* coba UUID lain */
      }
    }
    if (!service) {
      const services = await server.getPrimaryServices();
      service = services[0] || null;
    }
    if (!service) throw new Error("Tidak ada service ditemukan.");

    let characteristic: BluetoothRemoteGATTCharacteristic | null = null;
    for (const uuid of WRITE_CHARS) {
      try {
        characteristic = await service.getCharacteristic(uuid);
        if (characteristic) break;
      } catch {
        /* coba UUID lain */
      }
    }
    if (!characteristic) {
      const chars = await service.getCharacteristics();
      characteristic = chars.find((c) => c.properties.write || c.properties.writeWithoutResponse) || null;
    }
    if (!characteristic) throw new Error("Tidak ada characteristic tulis ditemukan.");

    // Tulis per chunk (aman untuk MTU BLE kecil).
    const CHUNK = 180;
    for (let i = 0; i < bytesToPrint.length; i += CHUNK) {
      const slice = bytesToPrint.slice(i, i + CHUNK);
      await characteristic.writeValue(slice);
      await new Promise((r) => setTimeout(r, 20));
    }

    await device.gatt!.disconnect();
    return { ok: true };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    try {
      await device.gatt!.disconnect();
    } catch {
      /* abaikan */
    }
    return { ok: false, error: "Gagal cetak: " + msg };
  }
}
