import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { readError } from '../../core/api.service';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule],
  template: `
    <div class="wrap">
      <div class="brand"><span class="logo">SF</span> StockFlow</div>
      <form class="card box" [formGroup]="form" (ngSubmit)="submit()">
        <h1>Sign in</h1>
        <p class="muted">Inventory &amp; order management</p>
        @if (error()) { <div class="alert error">{{ error() }}</div> }
        <div class="field">
          <label for="email">Email</label>
          <input id="email" class="input" type="email" formControlName="email" autocomplete="username" />
        </div>
        <div class="field">
          <label for="password">Password</label>
          <input id="password" class="input" type="password" formControlName="password" autocomplete="current-password" />
        </div>
        <button class="btn primary full" type="submit" [disabled]="form.invalid || loading()">
          {{ loading() ? 'Signing in…' : 'Sign in' }}
        </button>
        <div class="demo">
          <span class="muted">Try the demo:</span>
          <button type="button" class="btn sm" (click)="useDemo('admin')">Admin</button>
          <button type="button" class="btn sm" (click)="useDemo('staff')">Staff</button>
        </div>
      </form>
      <p class="muted foot">Angular · Node.js · Express · PostgreSQL</p>
    </div>
  `,
  styles: `
    .wrap { min-height: 100vh; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 20px;
      background: radial-gradient(circle at 20% 10%, #e3eafe, transparent 40%), var(--bg); }
    .brand { display: flex; align-items: center; gap: 10px; font-weight: 700; font-size: 20px; margin-bottom: 18px; }
    .logo { width: 36px; height: 36px; border-radius: 9px; background: var(--primary); color: #fff; display: grid; place-items: center; font-size: 14px; }
    .box { width: 100%; max-width: 380px; padding: 28px; }
    .box h1 { margin-bottom: 4px; } .box p { margin: 0 0 20px; }
    .full { width: 100%; justify-content: center; margin-top: 4px; }
    .demo { display: flex; align-items: center; gap: 8px; margin-top: 18px; padding-top: 16px; border-top: 1px solid var(--border); }
    .foot { margin-top: 16px; font-size: 12px; }
  `,
})
export class LoginComponent {
  private auth = inject(AuthService);
  private router = inject(Router);

  form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });
  loading = signal(false);
  error = signal('');

  useDemo(role: 'admin' | 'staff'): void {
    this.form.setValue(role === 'admin'
      ? { email: 'admin@stockflow.demo', password: 'Admin@123' }
      : { email: 'staff@stockflow.demo', password: 'Staff@123' });
    this.submit();
  }

  async submit(): Promise<void> {
    if (this.form.invalid) return;
    this.loading.set(true);
    this.error.set('');
    try {
      const { email, password } = this.form.getRawValue();
      await this.auth.login(email, password);
      this.router.navigate(['/dashboard']);
    } catch (err) {
      this.error.set(readError(err).message);
    } finally {
      this.loading.set(false);
    }
  }
}
