import { Component, computed, input } from '@angular/core';
import { DecimalPipe } from '@angular/common';

export interface BarPoint { label: string; value: number; hint?: string }

/** Lightweight responsive SVG bar chart (no chart library needed). */
@Component({
  selector: 'app-bar-chart',
  imports: [DecimalPipe],
  template: `
    <svg [attr.viewBox]="'0 0 ' + W + ' ' + H" preserveAspectRatio="none" class="chart" role="img" aria-label="Bar chart">
      @for (t of ticks(); track t) {
        <line [attr.x1]="PAD_L" [attr.x2]="W" [attr.y1]="y(t)" [attr.y2]="y(t)" class="grid" />
        <text [attr.x]="PAD_L - 6" [attr.y]="y(t) + 4" class="axis" text-anchor="end">{{ short(t) }}</text>
      }
      @for (p of points(); track p.label; let i = $index) {
        <rect [attr.x]="x(i)" [attr.y]="y(p.value)" [attr.width]="barW()" [attr.height]="H - PAD_B - y(p.value)" rx="3" class="bar">
          <title>{{ p.label }}: ₹{{ p.value | number: '1.0-0' }}{{ p.hint ? ' · ' + p.hint : '' }}</title>
        </rect>
        @if (i % labelEvery() === 0) {
          <text [attr.x]="x(i) + barW() / 2" [attr.y]="H - 6" class="axis" text-anchor="middle">{{ p.label }}</text>
        }
      }
    </svg>
  `,
  styles: `
    .chart { width: 100%; height: 220px; display: block; }
    .grid { stroke: #eef0f5; }
    .axis { font-size: 10px; fill: #8a93a8; }
    .bar { fill: var(--primary); opacity: .85; transition: opacity .15s; }
    .bar:hover { opacity: 1; }
  `,
})
export class BarChartComponent {
  points = input.required<BarPoint[]>();

  readonly W = 600;
  readonly H = 220;
  readonly PAD_L = 44;
  readonly PAD_B = 24;

  /** Round axis step (1, 2, 2.5 or 5 x 10^n) so tick labels are clean numbers. */
  private step = computed(() => {
    const raw = Math.max(0, ...this.points().map((p) => p.value)) / 4 || 250;
    const pow = Math.pow(10, Math.floor(Math.log10(raw)));
    const nice = [1, 2, 2.5, 5, 10].find((f) => f * pow >= raw)!;
    return nice * pow;
  });
  private max = computed(() => this.step() * 4);
  ticks = computed(() => [0, 1, 2, 3, 4].map((i) => this.step() * i));
  barW = computed(() => ((this.W - this.PAD_L) / Math.max(1, this.points().length)) * 0.62);
  labelEvery = computed(() => Math.ceil(this.points().length / 7));

  x(i: number): number {
    const slot = (this.W - this.PAD_L) / this.points().length;
    return this.PAD_L + i * slot + (slot - this.barW()) / 2;
  }
  y(v: number): number {
    return 8 + (this.H - this.PAD_B - 8) * (1 - v / this.max());
  }
  short(v: number): string {
    return v >= 100000 ? (v / 100000).toFixed(1).replace('.0', '') + 'L' : v >= 1000 ? Math.round(v / 1000) + 'k' : String(v);
  }
}
