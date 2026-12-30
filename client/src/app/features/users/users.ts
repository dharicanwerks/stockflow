import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService, readError } from '../../core/api.service';
import { ToastService } from '../../core/toast.service';
import { User } from '../../core/models';
import { DialogComponent } from '../../shared/dialog';
import { StatusBadgeComponent } from '../../shared/status-badge';

/** Admin-only: list and add users. */
@Component({
  selector: 'app-users',
  imports: [DatePipe, ReactiveFormsModule, DialogComponent, StatusBadgeComponent],
  template: `
    <div class="page-head">
      <div><h1>Users</h1><p>Admins can do everything. Staff can't delete records, adjust stock or manage users.</p></div>
      <button class="btn primary" (click)="open()">+ New user</button>
    </div>
    <div class="card flush">
      <table class="table">
        <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Created</th></tr></thead>
        <tbody>
          @for (u of users(); track u.id) {
            <tr><td><b>{{ u.name }}</b></td><td>{{ u.email }}</td><td><app-status-badge [value]="u.role" /></td><td class="muted">{{ u.created_at | date: 'd MMM y' }}</td></tr>
          }
        </tbody>
      </table>
    </div>

    @if (creating()) {
      <app-dialog title="New user" (closed)="creating.set(false)">
        <form [formGroup]="form" (ngSubmit)="save()" id="userForm">
          @if (error()) { <div class="alert error">{{ error() }}</div> }
          <div class="field"><label>Name</label><input class="input" formControlName="name" /></div>
          <div class="field"><label>Email</label><input class="input" type="email" formControlName="email" /></div>
          <div class="form-grid">
            <div class="field"><label>Password (min 8)</label><input class="input" type="password" formControlName="password" autocomplete="new-password" /></div>
            <div class="field"><label>Role</label>
              <select class="input" formControlName="role"><option value="staff">Staff</option><option value="admin">Admin</option></select>
            </div>
          </div>
        </form>
        <ng-container footer>
          <button class="btn" type="button" (click)="creating.set(false)">Cancel</button>
          <button class="btn primary" type="submit" form="userForm" [disabled]="form.invalid || saving()">Create</button>
        </ng-container>
      </app-dialog>
    }
  `,
})
export class UsersComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  users = signal<User[]>([]);
  creating = signal(false);
  saving = signal(false);
  error = signal('');

  form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
    role: ['staff' as 'staff' | 'admin', Validators.required],
  });

  ngOnInit(): void { this.load(); }

  async load(): Promise<void> {
    this.users.set((await this.api.get<{ data: User[] }>('/users')).data);
  }

  open(): void {
    this.form.reset();
    this.error.set('');
    this.creating.set(true);
  }

  async save(): Promise<void> {
    this.saving.set(true);
    this.error.set('');
    try {
      await this.api.post('/users', this.form.getRawValue());
      this.toast.show('User created');
      this.creating.set(false);
      this.load();
    } catch (err) {
      this.error.set(readError(err).message);
    } finally {
      this.saving.set(false);
    }
  }
}
