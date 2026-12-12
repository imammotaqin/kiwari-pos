export interface Agg {
  date: string;
  label: string;
  total: number;
  count: number;
}

export interface TopProduct {
  name: string;
  qty: number;
  total: number;
}

export interface PaymentSlice {
  name: string;
  value: number;
}
