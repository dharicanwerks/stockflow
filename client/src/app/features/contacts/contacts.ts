import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ApiService, readError } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { ToastService } from '../../core/toast.service';
import { Contact } from '../../core/models';
import { DialogComponent } from '../../shared/dialog';

/** Suppliers and customers share this page; the route says which one (data.kind). */
@Component({
  selector: 'app-contacts',
  imports: [FormsModule, ReactiveFormsModule, DialogComponent],
  template: `
    <div class="page-head">
      <div><h1>{{ title }}</h1><p>{{ items().length }} {{ title.toLowerCase() }}</p></div>
      <button class="btn primary" (click)="openEdit(null)">+ New {{ singular }}</button>
    </div>
    <div class="card flush">
      <div class="row filters"><input class="input search" placeholder="Search name or city…" [ngModel]="search()" (ngModelChange)="onSearch($event)" /></div>
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>Name</th><th>City</th><th>Phone</th><th>Email</th><th></th></tr></thead>
          <tbody>
            @for (c of items(); track c.id) {
              <tr>
                <td><b>{{ c.name }}</b></td><td>{{ c.city }}</td><td class="muted">{{ c.phone }}</td><td class="muted">{{ c.email }}</td>
                <td class="right nowrap">
                  <button class="btn sm" (click)="openEdit(c)">Edit</button>
                  @if (auth.isAdmin()) { <button class="btn sm danger" (click)="toDelete.set(c)">Delete</button> }
                </td>
              </tr>
            } @empty { <tr><td colspan="5" class="empty">Nothing found.</td></tr> }
          </tbody>
        </table>
      </div>
    </div>

    @if (editing()) {
      <app-dialog [title]="selected() ? 'Edit ' + singular : 'New ' + singular" (closed)="editing.set(false)">
        <form [formGroup]="form" (ngSubmit)="save()" id="contactForm">
          @if (formError()) { <div class="alert error">{{ formError() }}</div> }
          <div class="field"><label>Name</label><input class="input" formControlName="name" /></div>
          <div class="form-grid">
            <div class="field"><label>Phone</label><input class="input" formControlName="phone" [class.invalid]="fieldErrors()['phone']" />
              @if (fieldErrors()['phone']) { <span class="error-text">{{ fieldErrors()['phone'] }}</span> }</div>
            <div class="field"><label>City</label><input class="input" formControlName="city" /></div>
            <div class="field full"><label>Email</label><input class="input" type="email" formControlName="email" [class.invalid]="fieldErrors()['email']" />
              @if (fieldErrors()['email']) { <span class="error-text">{{ fieldErrors()['email'] }}</span> }</div>
          </div>
        </form>
        <ng-container footer>
          <button class="btn" type="button" (click)="editing.set(false)">Cancel</button>
          <button class="btn primary" type="submit" form="contactForm" [disabled]="form.invalid || saving()">Save</button>
        </ng-container>
      </app-dialog>
    }

    @if (toDelete(); as c) {
      <app-dialog [title]="'Delete ' + singular" (closed)="toDelete.set(null)">
        <p>Delete <b>{{ c.name }}</b>? This is only possible if they have no orders.</p>
        <ng-container footer>
          <button class="btn" (click)="toDelete.set(null)">Cancel</button>
          <button class="btn danger solid" (click)="remove(c)">Delete</button>
        </ng-container>
      </app-dialog>
    }
  `,
  styles: `.filters { padding: 14px; border-bottom: 1px solid var(--border); } .search { max-width: 280px; } .nowrap { white-space: nowrap; } .nowrap .btn { margin-left: 4px; }`,
})
export class ContactsComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  auth = inject(AuthService);
  private kind = inject(ActivatedRoute).snapshot.data['kind'] as 'suppliers' | 'customers';

  title = this.kind === 'suppliers' ? 'Suppliers' : 'Customers';
  singular = this.kind === 'suppliers' ? 'supplier' : 'customer';
  items = signal<Contact[]>([]);
  search = signal('');
  editing = signal(false);
  selected = signal<Contact | null>(null);
  toDelete = signal<Contact | null>(null);
  saving = signal(false);
  formError = signal('');
  fieldErrors = signal<Record<string, string>>({});
  private timer?: ReturnType<typeof setTimeout>;

  form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    phone: [''],
    city: [''],
    email: ['', Validators.email],
  });

  ngOnInit(): void { this.load(); }

  async load(): Promise<void> {
    this.items.set((await this.api.get<{ data: Contact[] }>(`/${this.kind}`, { search: this.search() })).data);
  }

  onSearch(v: string): void {
    this.search.set(v);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.load(), 300);
  }

  openEdit(c: Contact | null): void {
    this.selected.set(c);
    this.formError.set('');
    this.fieldErrors.set({});
    this.form.reset({ name: c?.name || '', phone: c?.phone || '', city: c?.city || '', email: c?.email || '' });
    this.editing.set(true);
  }

  async save(): Promise<void> {
    this.saving.set(true);
    this.formError.set('');
    try {
      const c = this.selected();
      if (c) await this.api.put(`/${this.kind}/${c.id}`, this.form.getRawValue());
      else await this.api.post(`/${this.kind}`, this.form.getRawValue());
      this.toast.show(`${this.singular[0].toUpperCase() + this.singular.slice(1)} saved`);
      this.editing.set(false);
      this.load();
    } catch (err) {
      const e = readError(err);
      this.formError.set(e.message);
      this.fieldErrors.set(e.fields);
    } finally {
      this.saving.set(false);
    }
  }

  async remove(c: Contact): Promise<void> {
    try {
      await this.api.delete(`/${this.kind}/${c.id}`);
      this.toast.show(`${c.name} deleted`);
      this.load();
    } catch (err) {
      this.toast.show(readError(err).message, 'error');
    } finally {
      this.toDelete.set(null);
    }
  }
}
