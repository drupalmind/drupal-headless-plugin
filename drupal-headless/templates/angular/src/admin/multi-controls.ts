import { Component, ElementRef, computed, effect, input, output, signal, viewChild } from "@angular/core";
import type { EditorForm, Field, Item } from "../lib/editor";
import { searchReferences, uploadFile } from "../lib/api.js";
import * as w from "../lib/widgets.js";

// Controls that edit a field's whole list of items at once.

@Component({
  selector: "app-options-control",
  template: `
    @let f = field();
    @if (f.widget === "options_select") {
      <select #sel [id]="id()" [multiple]="multiple()" (change)="fromSelect(sel)">
        @if (!multiple()) {
          <option value="" [selected]="selected().size === 0">{{ f.required ? "Choose…" : "None" }}</option>
        }
        @for (o of f.options ?? []; track key(o)) {
          <option [value]="key(o)" [selected]="selected().has(key(o))">{{ o.label }}</option>
        }
      </select>
    } @else {
      <div class="choices" [attr.role]="multiple() ? 'group' : 'radiogroup'" [attr.aria-labelledby]="id() + '-label'">
        @if (!multiple() && !f.required) {
          <label class="choice"><input type="radio" [name]="id()" [checked]="selected().size === 0" (change)="update.emit([])" /> None</label>
        }
        @for (o of f.options ?? []; track key(o)) {
          <label class="choice">
            <input #c [type]="multiple() ? 'checkbox' : 'radio'" [name]="id()" [checked]="selected().has(key(o))"
              (change)="update.emit(w.chooseOption(f, items(), o, c.checked))" />
            {{ o.label }}
          </label>
        }
      </div>
    }
  `,
})
export class OptionsControl {
  readonly id = input.required<string>();
  readonly field = input.required<Field>();
  readonly items = input.required<Item[]>();
  readonly update = output<Item[]>();
  protected readonly w = w;
  protected readonly multiple = computed(() => this.field().cardinality !== 1);
  protected readonly selected = computed(() => w.selectedKeys(this.field(), this.items()));

  key(option: unknown) {
    return w.optionKey(this.field(), option);
  }
  fromSelect(select: HTMLSelectElement) {
    this.update.emit(w.itemsFromKeys(this.field(), [...select.selectedOptions].map((o) => o.value)));
  }
}

@Component({
  selector: "app-reference-picker",
  template: `
    <div class="picker">
      @if (items().length) {
        <ul class="chips">
          @for (i of items(); track i["id"]) {
            <li class="chip">
              {{ i["label"] }}
              <button type="button" [attr.aria-label]="'Remove ' + i['label']" (click)="removeItem(i)">×</button>
            </li>
          }
        </ul>
      }
      @if (!full()) {
        <div class="picker-search">
          <input #q [id]="id()" type="search" autocomplete="off" [placeholder]="placeholder()" [value]="query()"
            (focus)="open.set(true)" (blur)="close()" (input)="query.set(q.value)" />
          @if (open() && results().length) {
            <ul class="picker-results" role="listbox">
              @for (r of results(); track r.id) {
                <li><button type="button" role="option" aria-selected="false" (mousedown)="$event.preventDefault()" (click)="pick(r)">{{ r.label }}</button></li>
              }
            </ul>
          }
        </div>
      }
    </div>
  `,
})
export class ReferencePicker {
  readonly id = input.required<string>();
  readonly field = input.required<Field>();
  readonly items = input.required<Item[]>();
  readonly update = output<Item[]>();
  protected readonly query = signal("");
  protected readonly open = signal(false);
  protected readonly results = signal<{ type: string; id: string; label: string }[]>([]);
  protected readonly full = computed(() => w.referenceFull(this.field(), this.items()));
  protected readonly placeholder = computed(() => (this.field().cardinality !== 1 || this.items().length === 0 ? "Search…" : "Search to replace…"));

  constructor() {
    effect((onCleanup) => {
      const q = this.query();
      if (!this.open()) return;
      const url = this.field().autocomplete!;
      const timer = setTimeout(() => searchReferences(url, q).then((r) => this.results.set(r)).catch(() => this.results.set([])), 200);
      onCleanup(() => clearTimeout(timer));
    });
  }

  pick(result: { type: string; id: string; label: string }) {
    this.update.emit(w.addReference(this.field(), this.items(), result));
    this.query.set("");
    this.open.set(false);
  }
  removeItem(item: Item) {
    this.update.emit(this.items().filter((x) => x["id"] !== item["id"]));
  }
  close() {
    setTimeout(() => this.open.set(false), 150);
  }
}

@Component({
  selector: "app-file-upload",
  template: `
    @let f = field();
    <div class="files">
      @for (item of items(); track item["id"]; let i = $index) {
        <div class="file-item">
          @if (isImage() && item["url"]) {
            <img [src]="item['url']" alt="" class="file-thumb" />
          } @else {
            <span class="file-icon" aria-hidden="true">▤</span>
          }
          <div class="file-meta">
            <span class="file-name">{{ item["label"] }}</span>
            @if (isImage() && f.settings["alt_field"] !== false) {
              <input #alt type="text" aria-label="Alternative text" [placeholder]="'Alternative text' + (f.settings['alt_field_required'] ? ' (required)' : '')"
                [value]="item['meta']?.alt ?? ''" (input)="setMeta(i, { alt: alt.value })" />
            }
            @if (isImage() && f.settings["title_field"]) {
              <input #title type="text" aria-label="Image title" placeholder="Title" [value]="item['meta']?.title ?? ''" (input)="setMeta(i, { title: title.value })" />
            }
            @if (!isImage() && f.settings["description_field"]) {
              <input #desc type="text" aria-label="File description" placeholder="Description" [value]="item['meta']?.description ?? ''"
                (input)="setMeta(i, { description: desc.value })" />
            }
          </div>
          <button type="button" class="btn btn-ghost btn-sm" (click)="removeAt(i)">Remove</button>
        </div>
      }
      @if (room()) {
        <label class="dropzone" [class.is-busy]="busy()" [for]="id()" (dragover)="$event.preventDefault()" (drop)="drop($event)">
          <input #file [id]="id()" type="file" [attr.accept]="accept() || null" [multiple]="f.cardinality !== 1" hidden (change)="upload(file.files)" />
          <strong>{{ busy() ? "Uploading…" : isImage() ? "Drop an image or choose a file" : "Drop a file or choose one" }}</strong>
          @if (f.settings["file_extensions"]) {
            <span>{{ f.settings["file_extensions"] }}{{ f.settings["max_filesize"] ? " · up to " + f.settings["max_filesize"] : "" }}</span>
          }
        </label>
      }
      @if (error()) { <p class="field-error">{{ error() }}</p> }
    </div>
  `,
})
export class FileUpload {
  readonly id = input.required<string>();
  readonly field = input.required<Field>();
  readonly form = input.required<EditorForm>();
  readonly items = input.required<Item[]>();
  readonly update = output<Item[]>();
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly isImage = computed(() => this.field().type === "image");
  protected readonly room = computed(() => w.fileRoom(this.field(), this.items()));
  protected readonly accept = computed(() => w.fileAccept(this.field()));
  private readonly fileInput = viewChild<ElementRef<HTMLInputElement>>("file");

  async upload(list: FileList | null) {
    if (!list?.length) return;
    this.error.set(null);
    this.busy.set(true);
    try {
      const added: Item[] = [];
      for (const file of Array.from(list)) added.push(await uploadFile(this.form(), this.field(), file));
      this.update.emit(this.field().cardinality === 1 ? added.slice(0, 1) : [...this.items(), ...added]);
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.busy.set(false);
      const input = this.fileInput()?.nativeElement;
      if (input) input.value = "";
    }
  }
  drop(event: DragEvent) {
    event.preventDefault();
    this.upload(event.dataTransfer?.files ?? null);
  }
  setMeta(i: number, patch: Item) {
    this.update.emit(w.setItemMeta(this.items(), i, patch));
  }
  removeAt(i: number) {
    this.update.emit(this.items().filter((_, n) => n !== i));
  }
}
