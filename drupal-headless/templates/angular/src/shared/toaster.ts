import { Component, DestroyRef, inject, signal } from "@angular/core";
import { onToasts, type Toast } from "../lib/app.js";

@Component({
  selector: "app-toaster",
  template: `
    <div class="toaster" role="status" aria-live="polite">
      @for (t of toasts(); track t.id) {
        <div [class]="'toast toast-' + t.tone">{{ t.message }}</div>
      }
    </div>
  `,
})
export class Toaster {
  readonly toasts = signal<Toast[]>([]);
  constructor() {
    inject(DestroyRef).onDestroy(onToasts((list) => this.toasts.set(list)));
  }
}
