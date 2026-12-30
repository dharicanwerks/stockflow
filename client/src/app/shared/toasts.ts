import { Component, inject } from '@angular/core';
import { ToastService } from '../core/toast.service';

@Component({
  selector: 'app-toasts',
  template: `
    <div class="toasts" aria-live="polite">
      @for (t of toast.toasts(); track t.id) {
        <div class="toast {{ t.type }}" (click)="toast.dismiss(t.id)">{{ t.text }}</div>
      }
    </div>
  `,
  styles: `
    .toasts { position: fixed; right: 20px; bottom: 20px; display: flex; flex-direction: column; gap: 8px; z-index: 100; }
    .toast { min-width: 260px; max-width: 380px; padding: 12px 16px; border-radius: 8px; color: #fff; cursor: pointer;
      box-shadow: 0 8px 24px rgba(0,0,0,.18); font-weight: 500; animation: in .2s ease-out; }
    .toast.success { background: #12a150; } .toast.error { background: #d92d3a; } .toast.info { background: #3563e9; }
    @keyframes in { from { transform: translateY(8px); opacity: 0; } }
  `,
})
export class ToastsComponent {
  toast = inject(ToastService);
}
