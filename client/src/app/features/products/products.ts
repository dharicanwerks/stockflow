import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ApiService, readError } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { ToastService } from '../../core/toast.service';
import { Paged, Product, StockMovement } from '../../core/models';
import { DialogComponent } from '../../shared/dialog';
import { PagerComponent } from '../../shared/pager';
import { StatusBadgeComponent } from '../../shared/status-badge';

type Mode = 'none' | 'edit' | 'adjust' | 'history' | 'delete';

@Component({
  selector: 'app-products',
  imports: [CurrencyPipe, DatePipe, FormsModule, ReactiveFormsModule, DialogComponent, PagerComponent, StatusBadgeComponent],
  template: `
    <div class="page-head">
      <div><h1>Products</h1><p>{{ total() }} products in catalogue</p></div>
      <button class="btn primary" (click)="openEdit(null)">+ New product</button>
    </div>

    <div class="card flush">
      <div class="row filters">
        <input class="input search" placeholder="Search name or SKU…" [ngModel]="search()" (ngModelChange)="onSearch($event)" />
        <select class="input cat" [ngModel]="category()" (ngModelChange)="category.set($event); reload()">
          <option value="">All categories</option>
          @for (c of categories(); track c) { <option [value]="c">{{ c }}</option> }
        </select>
        <label class="checkbox"><input type="checkbox" [ngModel]="lowStock()" (ngModelChange)="lowStock.set($event); reload()" /> Low stock only</label>
      </div>
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr><th>SKU</th><th>Product</th><th>Category</th><th class="num">Cost</th><th class="num">Price</th><th class="num">Stock</th><th></th></tr>
          </thead>
          <tbody>
            @for (p of products(); track p.id) {
              <tr>
                <td class="mono muted">{{ p.sku }}</td>
                <td><b>{{ p.name }}</b></td>
                <td class="muted">{{ p.category }}</td>
                <td class="num">{{ p.cost_price | currency: 'INR' : 'symbol' : '1.0-2' }}</td>
                <td class="num">{{ p.sell_price | currency: 'INR' : 'symbol' : '1.0-2' }}</td>
                <td class="num">
                  <span class="badge" [class.red]="p.low_stock" [class.green]="!p.low_stock">{{ p.stock_qty }} {{ p.unit }}</span>
                </td>
                <td class="right actions">
                  <button class="btn sm" (click)="openHistory(p)">History</button>
                  <button class="btn sm" (click)="openEdit(p)">Edit</button>
                  @if (auth.isAdmin()) {
                    <button class="btn sm" (click)="openAdjust(p)">Adjust</button>
                    <button class="btn sm danger" (click)="selected.set(p); mode.set('delete')">Delete</button>
                  }
                </td>
              </tr>
            } @empty {
              <tr><td colspan="7" class="empty">{{ loading() ? 'Loading…' : 'No products match these filters.' }}</td></tr>
            }
          </tbody>
        </table>
      </div>
      <app-pager [page]="page()" [pageSize]="pageSize" [total]="total()" (pageChange)="page.set($event); load()" />
    </div>

    <!-- Add / edit -->
    @if (mode() === 'edit') {
      <app-dialog [title]="selected() ? 'Edit product' : 'New product'" (closed)="close()">
        <form [formGroup]="form" (ngSubmit)="save()" id="productForm">
          @if (formError()) { <div class="alert error">{{ formError() }}</div> }
          <div class="form-grid">
            <div class="field"><label>SKU</label>
              <input class="input" formControlName="sku" placeholder="e.g. KB-101" [class.invalid]="fieldErrors()['sku']" />
              @if (fieldErrors()['sku']) { <span class="error-text">{{ fieldErrors()['sku'] }}</span> }
            </div>
            <div class="field"><label>Unit</label><input class="input" formControlName="unit" placeholder="pcs, box, ream…" /></div>
            <div class="field full"><label>Name</label>
              <input class="input" formControlName="name" [class.invalid]="fieldErrors()['name']" />
              @if (fieldErrors()['name']) { <span class="error-text">{{ fieldErrors()['name'] }}</span> }
            </div>
            <div class="field full"><label>Category</label>
              <input class="input" formControlName="category" list="cats" [class.invalid]="fieldErrors()['category']" />
              <datalist id="cats">@for (c of categories(); track c) { <option [value]="c"></option> }</datalist>
              @if (fieldErrors()['category']) { <span class="error-text">{{ fieldErrors()['category'] }}</span> }
            </div>
            <div class="field"><label>Cost price (₹)</label><input class="input" type="number" min="0" step="0.01" formControlName="costPrice" /></div>
            <div class="field"><label>Selling price (₹)</label><input class="input" type="number" min="0" step="0.01" formControlName="sellPrice" /></div>
            <div class="field"><label>Reorder level</label><input class="input" type="number" min="0" formControlName="reorderLevel" /></div>
          </div>
          @if (!selected()) { <p class="muted note">Stock starts at 0. Add stock by receiving a purchase order.</p> }
        </form>
        <ng-container footer>
          <button class="btn" type="button" (click)="close()">Cancel</button>
          <button class="btn primary" type="submit" form="productForm" [disabled]="form.invalid || saving()">{{ saving() ? 'Saving…' : 'Save' }}</button>
        </ng-container>
      </app-dialog>
    }

    <!-- Stock adjustment (admin) -->
    @if (mode() === 'adjust' && selected(); as p) {
      <app-dialog [title]="'Adjust stock: ' + p.name" (closed)="close()">
        <div class="alert info">Current stock: <b>{{ p.stock_qty }} {{ p.unit }}</b>. Use a negative number to remove stock.</div>
        @if (formError()) { <div class="alert error">{{ formError() }}</div> }
        <div class="field"><label>Change</label><input class="input" type="number" [(ngModel)]="adjustChange" placeholder="e.g. -2 or 10" /></div>
        <div class="field"><label>Reason</label><input class="input" [(ngModel)]="adjustNote" placeholder="e.g. Damaged in transit, stock count correction" /></div>
        <ng-container footer>
          <button class="btn" (click)="close()">Cancel</button>
          <button class="btn primary" [disabled]="!adjustChange || adjustNote.trim().length < 3 || saving()" (click)="adjust()">Apply</button>
        </ng-container>
      </app-dialog>
    }

    <!-- History -->
    @if (mode() === 'history' && selected(); as p) {
      <app-dialog [title]="'Stock history: ' + p.name" [wide]="true" (closed)="close()">
        <table class="table">
          <thead><tr><th>Date</th><th>Type</th><th>Reference</th><th>By</th><th class="num">Change</th></tr></thead>
          <tbody>
            @for (m of history(); track m.id) {
              <tr>
                <td>{{ m.created_at | date: 'd MMM y, h:mm a' }}</td>
                <td><app-status-badge [value]="m.reason" /></td>
                <td class="muted">{{ ref(m) }}</td>
                <td class="muted">{{ m.created_by_name }}</td>
                <td class="num"><b [class.pos]="m.change > 0" [class.neg]="m.change < 0">{{ m.change > 0 ? '+' : '' }}{{ m.change }}</b></td>
              </tr>
            } @empty { <tr><td colspan="5" class="empty">No movements yet.</td></tr> }
          </tbody>
        </table>
        <ng-container footer><button class="btn" (click)="close()">Close</button></ng-container>
      </app-dialog>
    }

    <!-- Delete confirmation -->
    @if (mode() === 'delete' && selected(); as p) {
      <app-dialog title="Delete product" (closed)="close()">
        <p>Delete <b>{{ p.name }}</b> ({{ p.sku }})? It will be hidden from the catalogue but kept in past orders and history.</p>
        <ng-container footer>
          <button class="btn" (click)="close()">Cancel</button>
          <button class="btn danger solid" [disabled]="saving()" (click)="remove()">Delete</button>
        </ng-container>
      </app-dialog>
    }
  `,
  styles: `
    .filters { padding: 14px; border-bottom: 1px solid var(--border); }
    .search { max-width: 280px; } .cat { max-width: 220px; }
    .actions { white-space: nowrap; } .actions .btn { margin-left: 4px; }
    .note { font-size: 13px; margin: 0; }
    .pos { color: var(--success); } .neg { color: var(--danger); }
  `,
})
export class ProductsComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private route = inject(ActivatedRoute);
  auth = inject(AuthService);

  products = signal<Product[]>([]);
  categories = signal<string[]>([]);
  total = signal(0);
  page = signal(1);
  readonly pageSize = 15;
  search = signal('');
  category = signal('');
  lowStock = signal(false);
  loading = signal(false);

  mode = signal<Mode>('none');
  selected = signal<Product | null>(null);
  history = signal<StockMovement[]>([]);
  saving = signal(false);
  formError = signal('');
  fieldErrors = signal<Record<string, string>>({});
  adjustChange: number | null = null;
  adjustNote = '';

  form = inject(FormBuilder).nonNullable.group({
    sku: ['', [Validators.required, Validators.pattern(/^[A-Za-z0-9-]{2,30}$/)]],
    name: ['', [Validators.required, Validators.minLength(2)]],
    category: ['', [Validators.required, Validators.minLength(2)]],
    unit: ['pcs'],
    costPrice: [0, [Validators.required, Validators.min(0)]],
    sellPrice: [0, [Validators.required, Validators.min(0)]],
    reorderLevel: [10, [Validators.required, Validators.min(0)]],
  });

  private searchTimer?: ReturnType<typeof setTimeout>;

  ngOnInit(): void {
    this.lowStock.set(this.route.snapshot.queryParamMap.get('lowStock') === 'true');
    this.load();
    this.loadCategories();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    try {
      const res = await this.api.get<Paged<Product>>('/products', {
        search: this.search(), category: this.category(), lowStock: this.lowStock() || null,
        page: this.page(), pageSize: this.pageSize,
      });
      this.products.set(res.data);
      this.total.set(res.total);
    } catch (err) {
      this.toast.show(readError(err).message, 'error');
    } finally {
      this.loading.set(false);
    }
  }

  async loadCategories(): Promise<void> {
    this.categories.set((await this.api.get<{ data: string[] }>('/products/categories')).data);
  }

  reload(): void {
    this.page.set(1);
    this.load();
  }

  onSearch(value: string): void {
    this.search.set(value);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.reload(), 300); // debounce typing
  }

  openEdit(p: Product | null): void {
    this.selected.set(p);
    this.resetErrors();
    this.form.reset(p
      ? { sku: p.sku, name: p.name, category: p.category, unit: p.unit, costPrice: p.cost_price, sellPrice: p.sell_price, reorderLevel: p.reorder_level }
      : { sku: '', name: '', category: '', unit: 'pcs', costPrice: 0, sellPrice: 0, reorderLevel: 10 });
    this.mode.set('edit');
  }

  async save(): Promise<void> {
    if (this.form.invalid) return;
    this.saving.set(true);
    this.resetErrors();
    try {
      const p = this.selected();
      if (p) await this.api.put(`/products/${p.id}`, this.form.getRawValue());
      else await this.api.post('/products', this.form.getRawValue());
      this.toast.show(p ? 'Product updated' : 'Product created');
      this.close();
      this.load();
      this.loadCategories();
    } catch (err) {
      const e = readError(err);
      this.formError.set(e.message);
      this.fieldErrors.set(e.fields);
    } finally {
      this.saving.set(false);
    }
  }

  openAdjust(p: Product): void {
    this.selected.set(p);
    this.resetErrors();
    this.adjustChange = null;
    this.adjustNote = '';
    this.mode.set('adjust');
  }

  async adjust(): Promise<void> {
    this.saving.set(true);
    this.resetErrors();
    try {
      await this.api.post('/stock/adjust', { productId: this.selected()!.id, change: this.adjustChange, note: this.adjustNote });
      this.toast.show('Stock adjusted');
      this.close();
      this.load();
    } catch (err) {
      this.formError.set(readError(err).message);
    } finally {
      this.saving.set(false);
    }
  }

  async openHistory(p: Product): Promise<void> {
    this.selected.set(p);
    this.history.set([]);
    this.mode.set('history');
    this.history.set((await this.api.get<{ data: StockMovement[] }>('/stock/movements', { productId: p.id, limit: 100 })).data);
  }

  async remove(): Promise<void> {
    this.saving.set(true);
    try {
      await this.api.delete(`/products/${this.selected()!.id}`);
      this.toast.show('Product deleted');
      this.close();
      this.load();
    } catch (err) {
      this.toast.show(readError(err).message, 'error');
    } finally {
      this.saving.set(false);
    }
  }

  ref(m: StockMovement): string {
    if (m.ref_type === 'purchase_order') return `PO-${String(m.ref_id).padStart(5, '0')}`;
    if (m.ref_type === 'sales_order') return `SO-${String(m.ref_id).padStart(5, '0')}`;
    return m.note || '';
  }

  close(): void {
    this.mode.set('none');
    this.selected.set(null);
  }

  private resetErrors(): void {
    this.formError.set('');
    this.fieldErrors.set({});
  }
}
