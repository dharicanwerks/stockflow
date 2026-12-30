import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ApiService } from '../../core/api.service';
import { StockMovement } from '../../core/models';
import { StatusBadgeComponent } from '../../shared/status-badge';

@Component({
  selector: 'app-stock-history',
  imports: [DatePipe, StatusBadgeComponent],
  template: `
    <div class="page-head"><div><h1>Stock History</h1><p>Every change to stock, newest first (last 200)</p></div></div>
    <div class="card flush">
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>Date</th><th>Product</th><th>Type</th><th>Reference / note</th><th>By</th><th class="num">Change</th></tr></thead>
          <tbody>
            @for (m of rows(); track m.id) {
              <tr>
                <td class="muted">{{ m.created_at | date: 'd MMM y, h:mm a' }}</td>
                <td>{{ m.product_name }} <span class="muted mono">{{ m.sku }}</span></td>
                <td><app-status-badge [value]="m.reason" /></td>
                <td class="muted">{{ ref(m) }}</td>
                <td class="muted">{{ m.created_by_name }}</td>
                <td class="num"><b [style.color]="m.change > 0 ? 'var(--success)' : 'var(--danger)'">{{ m.change > 0 ? '+' : '' }}{{ m.change }}</b></td>
              </tr>
            } @empty { <tr><td colspan="6" class="empty">No stock movements yet.</td></tr> }
          </tbody>
        </table>
      </div>
    </div>
  `,
})
export class StockHistoryComponent implements OnInit {
  private api = inject(ApiService);
  rows = signal<StockMovement[]>([]);

  async ngOnInit(): Promise<void> {
    this.rows.set((await this.api.get<{ data: StockMovement[] }>('/stock/movements', { limit: 200 })).data);
  }

  ref(m: StockMovement): string {
    if (m.ref_type === 'purchase_order') return `PO-${String(m.ref_id).padStart(5, '0')}`;
    if (m.ref_type === 'sales_order') return `SO-${String(m.ref_id).padStart(5, '0')}`;
    return m.note || '';
  }
}
