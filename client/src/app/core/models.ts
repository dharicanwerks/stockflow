export type Role = 'admin' | 'staff';
export interface User { id: number; name: string; email: string; role: Role; created_at?: string }

export interface Product {
  id: number; sku: string; name: string; category: string; unit: string;
  cost_price: number; sell_price: number; stock_qty: number; reorder_level: number;
  low_stock: boolean; updated_at: string;
}

export interface Contact { id: number; name: string; email: string | null; phone: string | null; city: string | null }

export type OrderKind = 'purchase' | 'sales';
export type OrderStatus = 'ordered' | 'received' | 'confirmed' | 'shipped' | 'cancelled';

export interface OrderItem {
  id: number; product_id: number; product_name: string; sku: string; qty: number;
  unit_cost?: number; unit_price?: number; line_total: number; available_qty?: number;
}

export interface Order {
  id: number; number: string; status: OrderStatus; total: number; notes: string | null;
  created_at: string; received_at?: string | null; shipped_at?: string | null;
  supplier_name?: string; customer_name?: string; created_by_name?: string;
  item_count?: number; items?: OrderItem[];
}

export interface StockMovement {
  id: number; product_id: number; product_name: string; sku: string; change: number;
  reason: 'purchase' | 'sale' | 'adjustment'; ref_type: string | null; ref_id: number | null;
  note: string | null; created_by_name: string | null; created_at: string;
}

export interface Paged<T> { data: T[]; page: number; pageSize: number; total: number }

export interface Dashboard {
  totals: {
    product_count: number; stock_value: number; low_stock_count: number;
    orders_to_ship: number; purchases_pending: number; revenue_30d: number;
  };
  lowStock: { id: number; sku: string; name: string; stock_qty: number; reorder_level: number }[];
  salesByDay: { day: string; revenue: number; orders: number }[];
  topProducts: { id: number; name: string; qty_sold: number; revenue: number }[];
  recentMovements: { id: number; change: number; reason: string; created_at: string; product_name: string }[];
}

/** Error body returned by the API. */
export interface ApiError { error: string; message: string; details?: { field: string; message: string }[] | any }
