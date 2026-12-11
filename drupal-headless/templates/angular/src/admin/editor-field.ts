import { Component, computed, input, output } from "@angular/core";
import type { EditorForm, Field, Item } from "../lib/editor";
import * as w from "../lib/widgets.js";
import { FileUpload, OptionsControl, ReferencePicker } from "./multi-controls";
import { SingleControl } from "./single-control";

/** One Drupal field: label, the control for its widget kind (lib/widgets.js), help and errors. */
@Component({
  selector: "app-editor-field",
  imports: [SingleControl, OptionsControl, ReferencePicker, FileUpload],
  template: `
    @let f = field();
    <div [class]="'field field-' + f.type" [class.has-error]="!!error()">
      @if (kind() !== "toggle") {
        <label class="field-label" [id]="id() + '-label'" [for]="id()">
          {{ f.label }}@if (f.required) {<span class="req" title="Required"> *</span>}
        </label>
      }
      @switch (kind()) {
        @case (null) {
          <p class="field-note">
            This field uses Drupal's <code>{{ f.widget }}</code> widget, which this app can't edit yet. Its value is kept; change it in Drupal.
          </p>
        }
        @case ("options") { <app-options-control [id]="id()" [field]="f" [items]="items()" (update)="update.emit($event)" /> }
        @case ("reference") { <app-reference-picker [id]="id()" [field]="f" [items]="items()" (update)="update.emit($event)" /> }
        @case ("files") { <app-file-upload [id]="id()" [field]="f" [form]="form()" [items]="items()" (update)="update.emit($event)" /> }
        @default {
          @if (f.cardinality === 1) {
            <app-single-control [id]="id()" [kind]="kind()!" [field]="f" [form]="form()" [item]="items()[0] ?? {}" (update)="update.emit([$event])" />
          } @else {
            <div class="multi">
              @for (item of rows(); track $index; let i = $index) {
                <div class="multi-row">
                  <app-single-control [id]="i === 0 ? id() : id() + '-' + i" [kind]="kind()!" [field]="f" [form]="form()" [item]="item" (update)="setRow(i, $event)" />
                  @if (rows().length > 1) {
                    <button type="button" class="btn btn-ghost btn-sm" [attr.aria-label]="'Remove item ' + (i + 1)" (click)="removeRow(i)">Remove</button>
                  }
                </div>
              }
              @if (rows().length < max()) {
                <button type="button" class="link-btn" (click)="update.emit([...rows(), {}])">Add another item</button>
              }
            </div>
          }
        }
      }
      @if (f.problem) { <p class="field-note">{{ f.problem }}</p> }
      @if (error()) { <p class="field-error" role="alert">{{ error() }}</p> }
      @if (f.description) { <p class="field-help">{{ f.description }}</p> }
    </div>
  `,
})
export class EditorField {
  readonly field = input.required<Field>();
  readonly form = input.required<EditorForm>();
  readonly items = input.required<Item[]>();
  readonly error = input<string | undefined>();
  readonly update = output<Item[]>();

  protected readonly id = computed(() => `field-${this.field().name}`);
  protected readonly kind = computed(() => w.widgetKind(this.field()));
  protected readonly rows = computed(() => (this.items().length ? this.items() : [{}]));
  protected readonly max = computed(() => w.maxItems(this.field()));

  setRow(i: number, item: Item) {
    this.update.emit(this.rows().map((x, n) => (n === i ? item : x)));
  }
  removeRow(i: number) {
    this.update.emit(this.rows().filter((_, n) => n !== i));
  }
}
