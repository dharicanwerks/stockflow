import { Routes } from '@angular/router';
import { adminGuard, authGuard, guestGuard } from './core/guards';

// Every page is lazy-loaded, so the first download stays small.
export const routes: Routes = [
  { path: 'login', canActivate: [guestGuard], loadComponent: () => import('./features/login/login').then((m) => m.LoginComponent) },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./features/layout/shell').then((m) => m.ShellComponent),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'dashboard', title: 'Dashboard · StockFlow', loadComponent: () => import('./features/dashboard/dashboard').then((m) => m.DashboardComponent) },
      { path: 'products', title: 'Products · StockFlow', loadComponent: () => import('./features/products/products').then((m) => m.ProductsComponent) },
      { path: 'purchase-orders', title: 'Purchase Orders · StockFlow', data: { kind: 'purchase' }, loadComponent: () => import('./features/orders/orders-list').then((m) => m.OrdersListComponent) },
      { path: 'purchase-orders/:id', title: 'Purchase Order · StockFlow', data: { kind: 'purchase' }, loadComponent: () => import('./features/orders/order-detail').then((m) => m.OrderDetailComponent) },
      { path: 'sales-orders', title: 'Sales Orders · StockFlow', data: { kind: 'sales' }, loadComponent: () => import('./features/orders/orders-list').then((m) => m.OrdersListComponent) },
      { path: 'sales-orders/:id', title: 'Sales Order · StockFlow', data: { kind: 'sales' }, loadComponent: () => import('./features/orders/order-detail').then((m) => m.OrderDetailComponent) },
      { path: 'suppliers', title: 'Suppliers · StockFlow', data: { kind: 'suppliers' }, loadComponent: () => import('./features/contacts/contacts').then((m) => m.ContactsComponent) },
      { path: 'customers', title: 'Customers · StockFlow', data: { kind: 'customers' }, loadComponent: () => import('./features/contacts/contacts').then((m) => m.ContactsComponent) },
      { path: 'stock-history', title: 'Stock History · StockFlow', loadComponent: () => import('./features/stock/stock-history').then((m) => m.StockHistoryComponent) },
      { path: 'users', title: 'Users · StockFlow', canActivate: [adminGuard], loadComponent: () => import('./features/users/users').then((m) => m.UsersComponent) },
    ],
  },
  { path: '**', redirectTo: '' },
];
