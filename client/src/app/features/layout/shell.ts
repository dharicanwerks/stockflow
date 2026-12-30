import { Component, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/auth.service';

/** App frame: sidebar navigation + top bar + routed page. */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div class="shell" [class.open]="menuOpen()">
      <aside>
        <div class="brand"><span class="logo">SF</span> StockFlow</div>
        <nav (click)="menuOpen.set(false)">
          @for (item of nav; track item.path) {
            @if (!item.admin || auth.isAdmin()) {
              <a [routerLink]="item.path" routerLinkActive="active"><span class="ic">{{ item.icon }}</span>{{ item.label }}</a>
            }
          }
        </nav>
      </aside>
      <div class="main">
        <header>
          <button class="icon-btn menu" (click)="menuOpen.set(!menuOpen())" aria-label="Menu">☰</button>
          <span class="spacer"></span>
          <div class="user">
            <div class="avatar">{{ auth.user()?.name?.charAt(0) }}</div>
            <div>
              <div class="name">{{ auth.user()?.name }}</div>
              <div class="role">{{ auth.user()?.role }}</div>
            </div>
          </div>
          <button class="btn sm" (click)="auth.logout()">Log out</button>
        </header>
        <main><router-outlet /></main>
      </div>
    </div>
  `,
  styles: `
    .shell { display: flex; min-height: 100vh; }
    aside { width: 232px; background: var(--sidebar); color: #c9d1e4; padding: 18px 12px; flex-shrink: 0; position: sticky; top: 0; height: 100vh; }
    .brand { display: flex; align-items: center; gap: 10px; color: #fff; font-weight: 700; font-size: 17px; padding: 4px 10px 22px; }
    .logo { width: 30px; height: 30px; border-radius: 8px; background: var(--primary); display: grid; place-items: center; font-size: 12px; }
    nav a { display: flex; align-items: center; gap: 10px; padding: 9px 12px; border-radius: 8px; color: #c9d1e4; margin-bottom: 2px; font-weight: 500; }
    nav a:hover { background: rgba(255,255,255,.06); color: #fff; }
    nav a.active { background: var(--primary); color: #fff; }
    .ic { width: 18px; text-align: center; }
    .main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    header { height: 60px; background: var(--surface); border-bottom: 1px solid var(--border); display: flex; align-items: center; gap: 14px; padding: 0 24px; position: sticky; top: 0; z-index: 10; }
    .user { display: flex; align-items: center; gap: 10px; }
    .avatar { width: 32px; height: 32px; border-radius: 50%; background: var(--primary-soft); color: var(--primary); display: grid; place-items: center; font-weight: 700; }
    .name { font-weight: 600; font-size: 13px; } .role { font-size: 12px; color: var(--muted); text-transform: capitalize; }
    main { padding: 24px; max-width: 1280px; width: 100%; }
    .menu { display: none; }
    @media (max-width: 900px) {
      aside { position: fixed; left: -240px; z-index: 40; transition: left .2s; }
      .shell.open aside { left: 0; box-shadow: 0 0 40px rgba(0,0,0,.3); }
      .menu { display: block; }
      main { padding: 16px; }
    }
  `,
})
export class ShellComponent {
  auth = inject(AuthService);
  menuOpen = signal(false);

  nav = [
    { path: '/dashboard', label: 'Dashboard', icon: '▦' },
    { path: '/products', label: 'Products', icon: '◫' },
    { path: '/purchase-orders', label: 'Purchase Orders', icon: '↓' },
    { path: '/sales-orders', label: 'Sales Orders', icon: '↑' },
    { path: '/suppliers', label: 'Suppliers', icon: '⌂' },
    { path: '/customers', label: 'Customers', icon: '☺' },
    { path: '/stock-history', label: 'Stock History', icon: '≡' },
    { path: '/users', label: 'Users', icon: '⚙', admin: true },
  ];
}
