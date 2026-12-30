import { OrderKind } from '../../core/models';

/** Everything that differs between purchase and sales orders, so one set of components handles both. */
export interface OrderConfig {
  kind: OrderKind;
  title: string;
  singular: string;
  api: string;
  route: string;
  party: string;            // Supplier / Customer
  partyApi: string;
  partyIdField: 'supplierId' | 'customerId';
  partyNameKey: 'supplier_name' | 'customer_name';
  priceField: 'unitCost' | 'unitPrice';
  priceKey: 'unit_cost' | 'unit_price';
  productPriceKey: 'cost_price' | 'sell_price';
  priceLabel: string;
  statuses: string[];
  openStatus: string;       // status in which the order can still be completed or cancelled
  completeAction: { label: string; path: string; done: string; confirm: string };
  dateKey: 'received_at' | 'shipped_at';
}

export const ORDER_CONFIG: Record<OrderKind, OrderConfig> = {
  purchase: {
    kind: 'purchase', title: 'Purchase Orders', singular: 'purchase order', api: '/purchase-orders', route: '/purchase-orders',
    party: 'Supplier', partyApi: '/suppliers', partyIdField: 'supplierId', partyNameKey: 'supplier_name',
    priceField: 'unitCost', priceKey: 'unit_cost', productPriceKey: 'cost_price', priceLabel: 'Unit cost',
    statuses: ['ordered', 'received', 'cancelled'], openStatus: 'ordered',
    completeAction: { label: 'Mark as received', path: 'receive', done: 'Goods received and stock updated',
      confirm: 'Receiving adds every line quantity to stock. This cannot be undone.' },
    dateKey: 'received_at',
  },
  sales: {
    kind: 'sales', title: 'Sales Orders', singular: 'sales order', api: '/sales-orders', route: '/sales-orders',
    party: 'Customer', partyApi: '/customers', partyIdField: 'customerId', partyNameKey: 'customer_name',
    priceField: 'unitPrice', priceKey: 'unit_price', productPriceKey: 'sell_price', priceLabel: 'Unit price',
    statuses: ['confirmed', 'shipped', 'cancelled'], openStatus: 'confirmed',
    completeAction: { label: 'Ship order', path: 'ship', done: 'Order shipped and stock updated',
      confirm: 'Shipping removes every line quantity from stock. If any product is short, nothing is changed.' },
    dateKey: 'shipped_at',
  },
};
