import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService, readError } from '../../core/api.service';
import { Dashboard } from '../../core/models';
import { BarChartComponent } from '../../shared/bar-chart';
import { StatusBadgeComponent } from '../../shared/status-badge';

@Component({
  selector: 'app-dashboard',
  imports: [CurrencyPipe, DatePipe, DecimalPipe, RouterLink, BarChartComponent, StatusBadgeComponent],
  template: `
    <div class="page-head">
      <div><h1>Dashboard</h1><p>Stock and sales at a glance</p></div>
      <button class="btn" (click)="load()">Refresh</button>
    </div>

    @if (error()) { <div class="alert error">{{ error() }}</div> }

    @if (data(); as d) {
      <div class="kpis">
        <div class="card kpi"><span>Revenue (30 days)</span><b>{{ d.totals.revenue_30d | currency: 'INR' : 'symbol' : '1.0-0' }}</b></div>
        <div class="card kpi"><span>Stock value (at cost)</span><b>{{ d.totals.stock_value | currency: 'INR' : 'symbol' : '1.0-0' }}</b></div>
        <a class="card kpi" routerLink="/sales-orders" [queryParams]="{ status: 'confirmed' }"><span>Orders to ship</span><b>{{ d.totals.orders_to_ship }}</b></a>
        <a class="card kpi" routerLink="/purchase-orders" [queryParams]="{ status: 'ordered' }"><span>Purchases pending</span><b>{{ d.totals.purchases_pending }}</b></a>
        <a class="card kpi" routerLink="/products" [queryParams]="{ lowStock: true }" [class.warn]="d.totals.low_stock_count > 0">
          <span>Low stock items</span><b>{{ d.totals.low_stock_count }}</b>
        </a>
        <a class="card kpi" routerLink="/products"><span>Active products</span><b>{{ d.totals.product_count }}</b></a>
      </div>

      <div class="grid two">
        <div class="card">
          <div class="row"><h2>Sales, last 14 days</h2><span class="spacer"></span><span class="muted">{{ chartTotal() | currency: 'INR' : 'symbol' : '1.0-0' }}</span></div>
          <app-bar-chart [points]="chartPoints()" />
        </div>
        <div class="card flush">
          <h2 class="pad">Low stock</h2>
          @if (d.lowStock.length) {
            <table class="table">
              <thead><tr><th>Product</th><th class="num">Stock</th><th class="num">Reorder at</th></tr></thead>
              <tbody>
                @for (p of d.lowStock; track p.id) {
                  <tr><td>{{ p.name }}<div class="muted small">{{ p.sku }}</div></td>
                    <td class="num"><span class="badge red">{{ p.stock_qty }}</span></td><td class="num">{{ p.reorder_level }}</td></tr>
                }
              </tbody>
            </table>
          } @else { <div class="empty">All products are above their reorder level.</div> }
        </div>
      </div>

      <div class="grid two">
        <div class="card flush">
          <h2 class="pad">Top products (30 days)</h2>
          <table class="table">
            <thead><tr><th>Product</th><th class="num">Qty sold</th><th class="num">Revenue</th></tr></thead>
            <tbody>
              @for (p of d.topProducts; track p.id) {
                <tr><td>{{ p.name }}</td><td class="num">{{ p.qty_sold | number }}</td><td class="num">{{ p.revenue | currency: 'INR' : 'symbol' : '1.0-0' }}</td></tr>
              } @empty { <tr><td colspan="3" class="empty">No sales yet.</td></tr> }
            </tbody>
          </table>
        </div>
        <div class="card flush">
          <div class="row pad"><h2>Recent stock movements</h2><span class="spacer"></span><a routerLink="/stock-history">View all</a></div>
          <table class="table">
            <tbody>
              @for (m of d.recentMovements; track m.id) {
                <tr>
                  <td>{{ m.product_name }}<div class="muted small">{{ m.created_at | date: 'd MMM, h:mm a' }}</div></td>
                  <td><app-status-badge [value]="m.reason" /></td>
                  <td class="num" [class.pos]="m.change > 0" [class.neg]="m.change < 0">{{ m.change > 0 ? '+' : '' }}{{ m.change }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    } @else if (!error()) {
      <div class="card empty">Loading…</div>
    }
  `,
  styles: `
    .kpis { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 14px; margin-bottom: 16px; }
    .kpi { display: flex; flex-direction: column; gap: 6px; color: inherit; }
    .kpi span { color: var(--muted); font-size: 13px; }
    .kpi b { font-size: 24px; letter-spacing: -.02em; }
    a.kpi:hover { border-color: var(--primary); }
    .kpi.warn b { color: var(--danger); }
    .two { grid-template-columns: 1.4fr 1fr; margin-bottom: 16px; }
    .pad { padding: 16px 18px 6px; margin: 0; }
    .small { font-size: 12px; }
    .pos { color: var(--success); font-weight: 600; } .neg { color: var(--danger); font-weight: 600; }
    @media (max-width: 1000px) { .two { grid-template-columns: 1fr; } }
  `,
})
export class DashboardComponent implements OnInit {
  private api = inject(ApiService);
  data = signal<Dashboard | null>(null);
  error = signal('');

  chartPoints = computed(() =>
    (this.data()?.salesByDay || []).map((d) => ({
      label: new Date(d.day + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
      value: d.revenue,
      hint: `${d.orders} order${d.orders === 1 ? '' : 's'}`,
    })),
  );
  chartTotal = computed(() => this.chartPoints().reduce((s, p) => s + p.value, 0));

  ngOnInit(): void {
    this.load();
  }

  async load(): Promise<void> {
    this.error.set('');
    try {
      const res = await this.api.get<{ data: Dashboard }>('/dashboard');
      this.data.set(res.data);
    } catch (err) {
      this.error.set(readError(err).message);
    }
  }
}
