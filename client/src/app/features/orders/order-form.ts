import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { FormArray, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { ApiService, readError } from '../../core/api.service';
import { Contact, Order, OrderKind, Paged, Product } from '../../core/models';
import { DialogComponent } from '../../shared/dialog';
import { ORDER_CONFIG } from './order-config';

/** Create a purchase or sales order with any number of product lines (FormArray). */
@Component({
  selector: 'app-order-form',
  imports: [CurrencyPipe, ReactiveFormsModule, DialogComponent],
  template: `
    <app-dialog [title]="'New ' + cfg().singular" [wide]="true" (closed)="closed.emit()">
      <form [formGroup]="form" (ngSubmit)="save()" id="orderForm">
        @if (error()) { <div class="alert error">{{ error() }}</div> }
        <div class="field party">
          <label>{{ cfg().party }}</label>
          <select class="input" formControlName="partyId">
            <option [ngValue]="null" disabled>Select {{ cfg().party.toLowerCase() }}…</option>
            @for (c of parties(); track c.id) { <option [ngValue]="c.id">{{ c.name }}{{ c.city ? ' · ' + c.city : '' }}</option> }
          </select>
        </div>

        <table class="table lines">
          <thead><tr><th>Product</th><th class="qty">Qty</th><th class="price">{{ cfg().priceLabel }} (₹)</th><th class="num">Line total</th><th></th></tr></thead>
          <tbody formArrayName="items">
            @for (line of items.controls; track line; let i = $index) {
              <tr [formGroupName]="i">
                <td>
                  <select class="input" formControlName="productId" (change)="onProductChange(i)">
                    <option [ngValue]="null" disabled>Select product…</option>
                    @for (p of products(); track p.id) {
                      <option [ngValue]="p.id">{{ p.name }} ({{ p.sku }}){{ cfg().kind === 'sales' ? ' · ' + p.stock_qty + ' in stock' : '' }}</option>
                    }
                  </select>
                  @if (stockWarning(i); as w) { <div class="error-text">{{ w }}</div> }
                </td>
                <td><input class="input" type="number" min="1" formControlName="qty" /></td>
                <td><input class="input" type="number" min="0" step="0.01" formControlName="price" /></td>
                <td class="num">{{ lineTotal(i) | currency: 'INR' : 'symbol' : '1.0-2' }}</td>
                <td><button type="button" class="icon-btn" [disabled]="items.length === 1" (click)="items.removeAt(i)" aria-label="Remove line">&times;</button></td>
              </tr>
            }
          </tbody>
        </table>
        <div class="row below">
          <button type="button" class="btn sm" (click)="addLine()">+ Add line</button>
          <span class="spacer"></span>
          <span class="total">Total: <b>{{ total() | currency: 'INR' : 'symbol' : '1.0-2' }}</b></span>
        </div>
        <div class="field"><label>Notes (optional)</label><textarea class="input" formControlName="notes"></textarea></div>
      </form>
      <ng-container footer>
        <button class="btn" type="button" (click)="closed.emit()">Cancel</button>
        <button class="btn primary" type="submit" form="orderForm" [disabled]="form.invalid || saving()">{{ saving() ? 'Creating…' : 'Create order' }}</button>
      </ng-container>
    </app-dialog>
  `,
  styles: `
    .party { max-width: 420px; }
    .lines td { padding: 8px 6px; vertical-align: top; } .lines th { padding: 8px 6px; }
    .qty { width: 90px; } .price { width: 140px; }
    .below { margin: 12px 0 16px; } .total { font-size: 15px; }
  `,
})
export class OrderFormComponent implements OnInit {
  private api = inject(ApiService);
  private fb = inject(FormBuilder);

  kind = input.required<OrderKind>();
  closed = output<void>();
  created = output<Order>();

  cfg = computed(() => ORDER_CONFIG[this.kind()]);
  parties = signal<Contact[]>([]);
  products = signal<Product[]>([]);
  saving = signal(false);
  error = signal('');

  form = this.fb.group({
    partyId: this.fb.control<number | null>(null, Validators.required),
    notes: this.fb.nonNullable.control(''),
    items: this.fb.array([this.newLine()]),
  });
  get items(): FormArray { return this.form.controls.items; }

  // Re-computes the total whenever any line changes.
  private formValue = toSignal(this.form.valueChanges, { initialValue: this.form.value });
  total = computed(() => (this.formValue().items || []).reduce((s, l) => s + (Number(l?.qty) || 0) * (Number(l?.price) || 0), 0));

  async ngOnInit(): Promise<void> {
    try {
      const [parties, products] = await Promise.all([
        this.api.get<{ data: Contact[] }>(this.cfg().partyApi),
        this.api.get<Paged<Product>>('/products', { pageSize: 100 }),
      ]);
      this.parties.set(parties.data);
      this.products.set(products.data);
    } catch (err) {
      this.error.set(readError(err).message);
    }
  }

  private newLine() {
    return this.fb.group({
      productId: this.fb.control<number | null>(null, Validators.required),
      qty: this.fb.control<number>(1, [Validators.required, Validators.min(1)]),
      price: this.fb.control<number>(0, [Validators.required, Validators.min(0)]),
    });
  }

  addLine(): void {
    this.items.push(this.newLine());
  }

  /** Pre-fills the price from the product (cost for purchases, selling price for sales). */
  onProductChange(i: number): void {
    const line = this.items.at(i);
    const p = this.products().find((x) => x.id === line.value.productId);
    if (p) line.patchValue({ price: p[this.cfg().productPriceKey] });
  }

  lineTotal(i: number): number {
    const v = this.formValue().items?.[i];
    return (Number(v?.qty) || 0) * (Number(v?.price) || 0);
  }

  /** For sales orders, warn early if the quantity is more than what's in stock (shipping would fail). */
  stockWarning(i: number): string | null {
    if (this.kind() !== 'sales') return null;
    const v = this.formValue().items?.[i];
    const p = this.products().find((x) => x.id === v?.productId);
    return p && (Number(v?.qty) || 0) > p.stock_qty ? `Only ${p.stock_qty} in stock. The order can be created but can't ship yet.` : null;
  }

  async save(): Promise<void> {
    if (this.form.invalid) return;
    this.saving.set(true);
    this.error.set('');
    const v = this.form.getRawValue();
    const body = {
      [this.cfg().partyIdField]: v.partyId,
      notes: v.notes,
      items: v.items.map((l: any) => ({ productId: l.productId, qty: l.qty, [this.cfg().priceField]: l.price })),
    };
    try {
      const res = await this.api.post<{ data: Order }>(this.cfg().api, body);
      this.created.emit(res.data);
    } catch (err) {
      this.error.set(readError(err).message);
    } finally {
      this.saving.set(false);
    }
  }
}
