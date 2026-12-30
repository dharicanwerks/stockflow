import { Component, input, output } from '@angular/core';

/** Modal dialog. Put the form in the default slot and buttons in [footer]. Closes on Esc. */
@Component({
  selector: 'app-dialog',
  host: { '(document:keydown.escape)': 'closed.emit()' },
  template: `
    <div class="overlay" (click)="closed.emit()">
      <div class="dialog" [class.wide]="wide()" (click)="$event.stopPropagation()" role="dialog" [attr.aria-label]="title()">
        <header>
          <h2>{{ title() }}</h2>
          <button type="button" class="icon-btn" (click)="closed.emit()" aria-label="Close">&times;</button>
        </header>
        <div class="body"><ng-content /></div>
        <footer><ng-content select="[footer]" /></footer>
      </div>
    </div>
  `,
})
export class DialogComponent {
  title = input.required<string>();
  wide = input(false);
  closed = output<void>();
}
