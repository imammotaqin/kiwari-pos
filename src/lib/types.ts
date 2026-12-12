export type Role = "owner" | "kasir";

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: Role;
  created_at: string;
}

export interface Category {
  id: string;
  name: string;
  sort: number;
}

export interface Product {
  id: string;
  name: string;
  price: number;
  category_id: string | null;
  active: boolean;
  sort: number;
}

export interface OrderItemInput {
  product_id: string;
  name: string;
  price: number;
  qty: number;
  note?: string;
}

export interface OrderItem extends OrderItemInput {
  id: string;
  order_id: string;
  subtotal: number;
}

export type PaymentMethod = "cash" | "qris" | "debit";

export type OrderSource = "pos" | "web";
export type OrderStatus = "paid" | "void" | "pending";

export interface Order {
  id: string;
  code: string;
  total: number;
  paid: number;
  change: number;
  payment_method: PaymentMethod;
  cashier_id: string | null;
  cashier_name: string;
  status: OrderStatus;
  source: OrderSource;
  created_at: string;
  items: OrderItem[];
  // Khusus order web (dari storefront)
  customer_name?: string | null;
  customer_phone?: string | null;
  customer_address?: string | null;
  customer_note?: string | null;
  customer_payment?: string | null;
}

export const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  cash: "Tunai",
  qris: "QRIS",
  debit: "Debit",
};
