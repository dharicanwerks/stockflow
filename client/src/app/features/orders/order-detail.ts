import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService, readError } from '../../core/api.service';
import { ToastService } from '../../core/toast.service';
import { Order, OrderKind } from '../../core/models';
import { DialogComponent } from '../../shared/dialog';
import { StatusBadgeComponent } from '../../shared/status-badge';
import { ORDER_CONFIG } from './order-config';

@Component({
  selector: 'app-order-detail',
  imports: [CurrencyPipe, DatePipe, RouterLink, DialogComponent, StatusBadgeComponent],
  template: `
    <a [routerLink]="cfg.route" class="back">← {{ cfg.title }}</a>

    @if (error()) { <div class="alert error">{{ error() }}</div> }

    @if (order(); as o) {
      <div class="page-head">
        <div class="row"><h1>{{ o.number }}</h1><app-status-badge [value]="o.status" /></div>
        @if (o.status === cfg.openStatus) {
          <div class="row">
            <button class="btn danger" (click)="confirm.set('cancel')">Cancel order</button>
            <button class="btn success" (click)="confirm.set('complete')">{{ cfg.completeAction.label }}</button>
          </div>
        }
      </div>

      <div class="grid meta">
        <div class="card"><span class="muted">{{ cfg.party }}</span><b>{{ o[cfg.partyNameKey] }}</b></div>
        <div class="card"><span class="muted">Created</span><b>{{ o.created_at | date: 'd MMM y, h:mm a' }}</b><small class="muted">by {{ o.created_by_name }}</small></div>
        <div class="card"><span class="muted">{{ cfg.kind === 'purchase' ? 'Received' : 'Shipped' }}</span><b>{{ o[cfg.dateKey] ? (o[cfg.dateKey] | date: 'd MMM y, h:mm a') : '—' }}</b></div>
        <div class="card"><span class="muted">Total</span><b>{{ o.total | currency: 'INR' : 'symbol' : '1.0-2' }}</b></div>
      </div>

      <div class="card flush">
        <table class="table">
          <thead>
            <tr><th>SKU</th><th>Product</th><th class="num">Qty</th><th class="num">{{ cfg.priceLabel }}</th><th class="num">Line total</th>
              @if (showStock(o)) { <th class="num">In stock</th> }
            </tr>
          </thead>
          <tbody>
            @for (i of o.items; track i.id) {
              <tr>
                <td class="mono muted">{{ i.sku }}</td>
                <td>{{ i.product_name }}</td>
                <td class="num">{{ i.qty }}</td>
                <td class="num">{{ i[cfg.priceKey] | currency: 'INR' : 'symbol' : '1.0-2' }}</td>
                <td class="num">{{ i.line_total | currency: 'INR' : 'symbol' : '1.0-2' }}</td>
                @if (showStock(o)) {
                  <td class="num"><span class="badge" [class.red]="(i.available_qty ?? 0) < i.qty" [class.green]="(i.available_qty ?? 0) >= i.qty">{{ i.available_qty }}</span></td>
                }
              </tr>
            }
          </tbody>
        </table>
      </div>
      @if (o.notes) { <div class="card notes"><span class="muted">Notes</span><p>{{ o.notes }}</p></div> }
    }

    @if (confirm(); as action) {
      <app-dialog [title]="action === 'complete' ? cfg.completeAction.label : 'Cancel order'" (closed)="confirm.set(null)">
        <p>{{ action === 'complete' ? cfg.completeAction.confirm : 'The order will be marked as cancelled. Stock is not affected.' }}</p>
        @if (actionError()) { <div class="alert error">{{ actionError() }}</div> }
        <ng-container footer>
          <button class="btn" (click)="confirm.set(null)">Back</button>
          <button class="btn" [class.success]="action === 'complete'" [class.danger]="action === 'cancel'" [disabled]="busy()" (click)="run(action)">
            {{ busy() ? 'Working…' : 'Confirm' }}
          </button>
        </ng-container>
      </app-dialog>
    }
  `,
  styles: `
    .back { display: inline-block; margin-bottom: 12px; font-weight: 500; }
    .meta { grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); margin-bottom: 16px; }
    .meta .card { display: flex; flex-direction: column; gap: 4px; }
    .meta b { font-size: 15px; }
    .notes { margin-top: 16px; } .notes p { margin: 6px 0 0; }
  `,
})
export class OrderDetailComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private route = inject(ActivatedRoute);

  cfg = ORDER_CONFIG[this.route.snapshot.data['kind'] as OrderKind];
  order = signal<Order | null>(null);
  error = signal('');
  confirm = signal<'complete' | 'cancel' | null>(null);
  busy = signal(false);
  actionError = signal('');

  ngOnInit(): void {
    this.load();
  }

  showStock(o: Order): boolean {
    return this.cfg.kind === 'sales' && o.status === 'confirmed';
  }

  async load(): Promise<void> {
    try {
      const id = this.route.snapshot.paramMap.get('id');
      this.order.set((await this.api.get<{ data: Order }>(`${this.cfg.api}/${id}`)).data);
    } catch (err) {
      this.error.set(readError(err).message);
    }
  }

  async run(action: 'complete' | 'cancel'): Promise<void> {
    this.busy.set(true);
    this.actionError.set('');
    try {
      const path = action === 'complete' ? this.cfg.completeAction.path : 'cancel';
      const res = await this.api.post<{ data: Order }>(`${this.cfg.api}/${this.order()!.id}/${path}`);
      this.order.set(res.data);
      this.confirm.set(null);
      this.toast.show(action === 'complete' ? this.cfg.completeAction.done : 'Order cancelled');
    } catch (err) {
      // e.g. INSUFFICIENT_STOCK: "Not enough stock for ..." is shown inside the dialog
      this.actionError.set(readError(err).message);
      this.load();
    } finally {
      this.busy.set(false);
    }
  }
}
