import { Component, computed, input, output } from '@angular/core';

@Component({
  selector: 'app-pager',
  template: `
    <div class="pager">
      <span>{{ from() }}–{{ to() }} of {{ total() }}</span>
      <div class="row">
        <button class="btn sm" [disabled]="page() <= 1" (click)="pageChange.emit(page() - 1)">Previous</button>
        <button class="btn sm" [disabled]="page() >= pages()" (click)="pageChange.emit(page() + 1)">Next</button>
      </div>
    </div>
  `,
})
export class PagerComponent {
  page = input.required<number>();
  pageSize = input.required<number>();
  total = input.required<number>();
  pageChange = output<number>();

  pages = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize())));
  from = computed(() => (this.total() === 0 ? 0 : (this.page() - 1) * this.pageSize() + 1));
  to = computed(() => Math.min(this.total(), this.page() * this.pageSize()));
}
