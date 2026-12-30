import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService, readError } from '../../core/api.service';
import { ToastService } from '../../core/toast.service';
import { Order, OrderKind, Paged } from '../../core/models';
import { PagerComponent } from '../../shared/pager';
import { StatusBadgeComponent } from '../../shared/status-badge';
import { ORDER_CONFIG } from './order-config';
import { OrderFormComponent } from './order-form';

@Component({
  selector: 'app-orders-list',
  imports: [CurrencyPipe, DatePipe, FormsModule, PagerComponent, StatusBadgeComponent, OrderFormComponent],
  template: `
    <div class="page-head">
      <div><h1>{{ cfg.title }}</h1><p>{{ total() }} orders</p></div>
      <button class="btn primary" (click)="creating.set(true)">+ New {{ cfg.singular }}</button>
    </div>

    <div class="card flush">
      <div class="row filters">
        <button class="btn sm" [class.primary]="!status()" (click)="setStatus('')">All</button>
        @for (s of cfg.statuses; track s) {
          <button class="btn sm cap" [class.primary]="status() === s" (click)="setStatus(s)">{{ s }}</button>
        }
      </div>
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>Order</th><th>{{ cfg.party }}</th><th>Date</th><th class="num">Items</th><th class="num">Total</th><th>Status</th></tr></thead>
          <tbody>
            @for (o of orders(); track o.id) {
              <tr class="clickable" (click)="open(o)">
                <td><b>{{ o.number }}</b></td>
                <td>{{ o[cfg.partyNameKey] }}</td>
                <td class="muted">{{ o.created_at | date: 'd MMM y' }}</td>
                <td class="num">{{ o.item_count }}</td>
                <td class="num">{{ o.total | currency: 'INR' : 'symbol' : '1.0-2' }}</td>
                <td><app-status-badge [value]="o.status" /></td>
              </tr>
            } @empty {
              <tr><td colspan="6" class="empty">{{ loading() ? 'Loading…' : 'No orders found.' }}</td></tr>
            }
          </tbody>
        </table>
      </div>
      <app-pager [page]="page()" [pageSize]="pageSize" [total]="total()" (pageChange)="page.set($event); load()" />
    </div>

    @if (creating()) {
      <app-order-form [kind]="cfg.kind" (closed)="creating.set(false)" (created)="onCreated($event)" />
    }
  `,
  styles: `.filters { padding: 12px 14px; border-bottom: 1px solid var(--border); } .cap { text-transform: capitalize; }`,
})
export class OrdersListComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  cfg = ORDER_CONFIG[this.route.snapshot.data['kind'] as OrderKind];
  orders = signal<Order[]>([]);
  total = signal(0);
  page = signal(1);
  readonly pageSize = 15;
  status = signal(this.route.snapshot.queryParamMap.get('status') || '');
  loading = signal(false);
  creating = signal(false);

  ngOnInit(): void {
    this.load();
  }

  setStatus(s: string): void {
    this.status.set(s);
    this.page.set(1);
    this.router.navigate([], { queryParams: { status: s || null }, replaceUrl: true });
    this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    try {
      const res = await this.api.get<Paged<Order>>(this.cfg.api, { status: this.status(), page: this.page(), pageSize: this.pageSize });
      this.orders.set(res.data);
      this.total.set(res.total);
    } catch (err) {
      this.toast.show(readError(err).message, 'error');
    } finally {
      this.loading.set(false);
    }
  }

  open(o: Order): void {
    this.router.navigate([this.cfg.route, o.id]);
  }

  onCreated(o: Order): void {
    this.creating.set(false);
    this.toast.show(`${o.number} created`);
    this.router.navigate([this.cfg.route, o.id]);
  }
}
