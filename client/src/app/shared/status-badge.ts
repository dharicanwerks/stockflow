import { Component, computed, input } from '@angular/core';

const COLORS: Record<string, string> = {
  ordered: 'blue', confirmed: 'blue', received: 'green', shipped: 'green', cancelled: 'grey',
  purchase: 'green', sale: 'blue', adjustment: 'amber', admin: 'blue', staff: 'grey',
};

@Component({
  selector: 'app-status-badge',
  template: `<span class="badge cap {{ color() }}">{{ value() }}</span>`,
})
export class StatusBadgeComponent {
  value = input.required<string>();
  color = computed(() => COLORS[this.value()] || 'grey');
}
