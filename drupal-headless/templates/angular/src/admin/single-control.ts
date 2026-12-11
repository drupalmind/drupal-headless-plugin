import { Component, ElementRef, computed, effect, input, output, signal, viewChild } from "@angular/core";
import type { EditorForm, Field, Item } from "../lib/editor";
import * as w from "../lib/widgets.js";

/** A small rich text editor that writes HTML for Drupal's Basic or Full HTML formats. */
@Component({
  selector: "app-rich-text",
  template: `
    <div class="rte" [class.rte-source]="source()">
      <div class="rte-toolbar" role="toolbar" [attr.aria-label]="label() + ' formatting'">
        @for (tool of tools; track $index) {
          @if (tool.sep) {
            <span class="rte-sep"></span>
          } @else {
            <button type="button" [class]="'rte-btn ' + (tool.className ?? '')" [title]="tool.label ?? ''" [attr.aria-label]="tool.label"
              [disabled]="source()" (mousedown)="$event.preventDefault()" (click)="run(tool)">{{ tool.icon }}</button>
          }
        }
        <button type="button" class="rte-btn rte-html" [class.is-on]="source()" [attr.aria-pressed]="source()" (click)="source.set(!source())">HTML</button>
      </div>
      @if (source()) {
        <textarea #code [id]="id()" class="rte-code" rows="12" [value]="value()" (input)="update.emit(code.value)"></textarea>
      } @else {
        <div #area [id]="id()" class="rte-area prose" role="textbox" aria-multiline="true" [attr.aria-label]="label()" contenteditable="true"
          (focus)="focus()" (input)="emitHtml()" (blur)="emitHtml()"></div>
      }
    </div>
  `,
})
export class RichText {
  readonly id = input.required<string>();
  readonly label = input.required<string>();
  readonly value = input("");
  readonly update = output<string>();
  protected readonly source = signal(false);
  protected readonly tools = w.RICH_TOOLS;
  protected readonly focus = w.richTextFocus;
  private readonly area = viewChild<ElementRef<HTMLElement>>("area");

  constructor() {
    // Set the HTML once each time the editable area appears, so typing never moves the cursor.
    effect(() => {
      const el = this.area()?.nativeElement;
      if (el && el.dataset["ready"] !== "1") {
        el.innerHTML = this.value() || "";
        el.dataset["ready"] = "1";
      }
    });
  }

  emitHtml() {
    this.update.emit(this.area()?.nativeElement.innerHTML ?? "");
  }
  run(tool: w.RichTool) {
    if (w.applyRichTool(tool, this.area()?.nativeElement)) this.emitHtml();
  }
}

@Component({
  selector: "app-formatted-text",
  imports: [RichText],
  template: `
    @let f = field();
    @if (f.widget === "text_textfield") {
      <input #t [id]="id()" type="text" [value]="item()['value'] ?? ''" (input)="set({ value: t.value })" />
    } @else {
      <div class="formatted">
        @if (f.widget === "text_textarea_with_summary") {
          @if (showSummary()) {
            <div class="summary">
              <label class="sub-label" [for]="id() + '-summary'">Summary</label>
              <textarea #s [id]="id() + '-summary'" [rows]="f.widget_settings['summary_rows'] || 2" [value]="item()['summary'] ?? ''"
                placeholder="Shown in listings. Leave empty to use the start of the text." (input)="set({ summary: s.value })"></textarea>
            </div>
          } @else {
            <button type="button" class="link-btn" (click)="showSummary.set(true)">Add a summary</button>
          }
        }
        @if (rich()) {
          <app-rich-text [id]="id()" [label]="f.label" [value]="item()['value'] ?? ''" (update)="set({ value: $event })" />
        } @else {
          <textarea #t [id]="id()" [rows]="f.widget_settings['rows'] || 8" [value]="item()['value'] ?? ''" (input)="set({ value: t.value })"></textarea>
        }
        @if (allowed().length > 1) {
          <div class="format-row">
            <label [for]="id() + '-format'">Text format</label>
            <select #fmt [id]="id() + '-format'" (change)="set({ format: fmt.value })">
              @for (option of allowed(); track option.id) {
                <option [value]="option.id" [selected]="option.id === format()">{{ option.label }}</option>
              }
            </select>
          </div>
        }
      </div>
    }
  `,
})
export class FormattedText {
  readonly id = input.required<string>();
  readonly field = input.required<Field>();
  readonly form = input.required<EditorForm>();
  readonly item = input.required<Item>();
  readonly update = output<Item>();
  protected readonly allowed = computed(() => w.allowedFormats(this.field(), this.form()));
  protected readonly format = computed(() => w.currentFormat(this.field(), this.form(), this.item()));
  protected readonly rich = computed(() => w.isRichFormat(this.format()));
  protected readonly showSummary = signal(false);

  ngOnInit() {
    this.showSummary.set(Boolean(this.item()["summary"]) || Boolean(this.field().widget_settings["show_summary"]));
  }
  set(patch: Item) {
    this.update.emit({ ...this.item(), format: this.format(), ...patch });
  }
}

/** Controls that edit one item; EditorField repeats them for multi-value fields. */
@Component({
  selector: "app-single-control",
  imports: [FormattedText],
  template: `
    @let f = field();
    @let it = item();
    @switch (kind()) {
      @case ("textarea") {
        <textarea #t [id]="id()" [rows]="f.widget_settings['rows'] || 4" [value]="it['value'] ?? ''"
          [attr.placeholder]="f.widget_settings['placeholder'] || null" (input)="set({ value: t.value })"></textarea>
      }
      @case ("formatted") {
        <app-formatted-text [id]="id()" [field]="f" [form]="form()" [item]="it" (update)="update.emit($event)" />
      }
      @case ("toggle") {
        <label class="toggle" [for]="id()">
          <input #c [id]="id()" type="checkbox" role="switch" [checked]="isOn()" (change)="set({ value: c.checked })" />
          <span class="toggle-track" aria-hidden="true"><span class="toggle-thumb"></span></span>
          <span class="toggle-label">{{ f.label }}</span>
        </label>
      }
      @case ("number") {
        <div class="affix">
          @if (f.settings["prefix"]) { <span>{{ f.settings["prefix"] }}</span> }
          <input #n [id]="id()" type="number" [attr.step]="step()" [attr.min]="f.settings['min'] ?? null" [attr.max]="f.settings['max'] ?? null"
            [value]="it['value'] ?? ''" (input)="set({ value: n.value === '' ? null : n.valueAsNumber })" />
          @if (f.settings["suffix"]) { <span>{{ f.settings["suffix"] }}</span> }
        </div>
      }
      @case ("link") {
        <div class="link-input">
          <input #u [id]="id()" type="text" inputmode="url" placeholder="https://example.com or /about" [value]="w.linkShown(it['uri'])"
            (input)="set({ uri: w.linkStored(u.value) })" />
          @if (titleMode() !== 0) {
            <input #lt type="text" [attr.aria-label]="f.label + ' link text'" [placeholder]="titleMode() === 2 ? 'Link text (required)' : 'Link text'"
              [value]="it['title'] ?? ''" (input)="set({ title: lt.value })" />
          }
        </div>
      }
      @case ("timestamp") {
        <input #d [id]="id()" type="datetime-local" [value]="w.toLocalInput(it['value'])" (input)="set({ value: w.fromLocalInput(d.value) })" />
      }
      @case ("date") {
        @if (f.settings["datetime_type"] === "date") {
          <input #d [id]="id()" type="date" [value]="it['value'] ?? ''" (input)="set({ value: d.value || null })" />
        } @else {
          <input #d [id]="id()" type="datetime-local" [value]="w.utcToLocalInput(it['value'])" (input)="set({ value: w.localInputToUtc(d.value) })" />
        }
      }
      @case ("path") {
        <input #p [id]="id()" type="text" placeholder="/about-us" [value]="it['alias'] ?? ''"
          (input)="update.emit(w.pathItem(f, it, p.value.trim()))" (blur)="fixAlias(p.value)" />
      }
      @default {
        <!-- text, email, tel, url -->
        <input #t [id]="id()" [type]="kind()" [value]="it['value'] ?? ''" [attr.maxlength]="f.settings['max_length'] || null"
          [attr.placeholder]="f.widget_settings['placeholder'] || null" (input)="set({ value: t.value })" />
      }
    }
  `,
})
export class SingleControl {
  readonly id = input.required<string>();
  readonly kind = input.required<w.Kind>();
  readonly field = input.required<Field>();
  readonly form = input.required<EditorForm>();
  readonly item = input.required<Item>();
  readonly update = output<Item>();
  protected readonly w = w;
  protected readonly isOn = computed(() => w.isOn(this.item()));
  protected readonly step = computed(() => w.numberStep(this.field()));
  protected readonly titleMode = computed(() => w.linkTitleMode(this.field()));

  set(patch: Item) {
    this.update.emit({ ...this.item(), ...patch });
  }
  fixAlias(value: string) {
    const v = value.trim();
    if (v && !v.startsWith("/")) this.set({ alias: `/${v}` });
  }
}
